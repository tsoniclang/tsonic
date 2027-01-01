import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/publication.tsonic.ts", { roots: ["src/index.ts"] });
});

test("publication distinguishes an external named ast from a function of the language", () => {
    assert.equal(client.externalAllowed(false), true);
    assert.equal(client.externalAllowed(true), false);
});

test("published operands cannot read an evaluation quotation", () => {
    assert.equal(client.publishedOperand(false), true);
    assert.equal(client.publishedOperand(true), false);
});

// Damage a copy after verification. The source and every unmodified copy must publish.
function candidate(source) {
    const project = client.createProject(false);
    client.limitSource(project, 10, 1000000, 100000, 100);
    client.limitAnalysis(project, 128, 100000000, 1000);
    client.limitEvaluation(project, 10000, 128, 100000);
    client.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    client.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    client.addModule(project, "app", "entry.ts", Buffer.from(source));
    client.addRoot(project, "app", "entry.ts");
    const result = client.checkSource(project);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly.program);
    return result.assembly.program;
}

function damage(program, name, change) {
    const copy = structuredClone(program);
    assert.equal(client.valid(copy), true);
    const code = copy.rows.instances.facts.find(row => row.name === name).code;
    change(code.body.rows, code.facts);
    assert.equal(client.valid(copy), false, name);
}

function references() {
    return candidate(`
        const k = 42;
        function plus(x: int32): int32 { return x + k; }
        export function fn(x: int32): (n: int32) => int32 { return (n: int32): int32 => x+n; }
        export function other(): (n: int32) => int32 { return plus; }
        export function flag(): boolean { return true; }
    `);
}

function corrupt(program, change) {
    const copy = structuredClone(program);
    assert.equal(client.valid(copy), true);
    const rows = copy.rows;
    const named = name => rows.instances.facts.find(row => row.name === name);
    change(rows, named, { position: 50000 });
    assert.equal(client.valid(copy), false);
}

test("P1 a callable constant names a function with that signature", () => {
    const program = references();
    const fn = rows => rows.constants.rows.find(row => row.value.target).value;
    corrupt(program, (rows, named, beyond) => {
        fn(rows).target.value = beyond;
    });
    corrupt(program, (rows, named) => {
        fn(rows).target.value.position = rows.instances.facts.indexOf(named("flag"));
    });
    corrupt(program, (rows, named) => {
        fn(rows).type = named("flag").signature.result;
    });
});

test("P1 scalar and module constants agree with their declared types", () => {
    const program = references();
    corrupt(program, (rows, named) => {
        const value = rows.moduleConstants.facts[0].value;
        rows.constants.rows[value.position].value.type = named("flag").signature.result;
    });
    corrupt(program, (rows, named, beyond) => {
        rows.moduleConstants.facts[0].value = beyond;
    });
    corrupt(program, (rows, named) => {
        rows.moduleConstants.facts[0].type = named("flag").signature.result;
    });
});

test("P1 list components use the element type, even when no body reads the element", () => {
    const program = candidate(`
        const a: int32[] = [2];
        export function first(): int32 { return a[0]; }
        export function flag(): boolean { return true; }
    `);
    corrupt(program, (rows, named) => {
        const elements = rows.constants.rows[rows.moduleConstants.facts[0].value.position].value.components;
        const bool = named("flag").signature.result.position;
        const index = rows.constants.rows.findIndex(row => row.value.type?.position === bool);
        assert.ok(index >= 0);
        rows.pool.positions.rows[elements.first] = index;
    });
    corrupt(program, (rows, named, beyond) => {
        const elements = rows.constants.rows[rows.moduleConstants.facts[0].value.position].value.components;
        rows.pool.positions.rows[elements.first] = beyond.position;
    });
});

test("P1 field and layout origins refer to sites in the program", () => {
    const program = candidate(`
        class Pair { a: int32; constructor() { this.a = 1; } }
        export function make(): Pair { return new Pair(); }
    `);
    corrupt(program, (rows, named, beyond) => {
        rows.classes.rows[0].origin.node = beyond;
    });
    corrupt(program, (rows, named, beyond) => {
        rows.fields.rows[0].origin.patternSource = beyond;
    });
});

test("P5 a constant operand belongs to the program even outside a call", () => {
    const program = candidate("export function plus(x: int32): int32 { return x + 7; }");
    damage(program, "plus", rows => {
        const addition = rows.operations.rows.find(row => row.operation.value.right);
        addition.operation.value.right.value = { position: 50000 };
    });
});

test("P1 and P5 a closure belongs to its enclosing instance and takes the declared captures", () => {
    const program = references();
    const build = rows => rows.operations.rows.find(row => row.operation.value.captures).operation.value;
    damage(program, "fn", rows => {
        build(rows).body = { position: 50000 };
    });
    corrupt(program, (rows, named) => {
        rows.closures.facts[0].owner.position = rows.instances.facts.indexOf(named("flag"));
    });
    damage(program, "fn", rows => {
        build(rows).captures.count = 0;
    });
    corrupt(program, (rows, named) => {
        const outer = named("fn").code.body.rows;
        outer.slots.rows[outer.captures.rows[0].value.position].type = named("flag").signature.result;
    });
    corrupt(program, (rows, named) => {
        const output = named("fn").code.body.rows;
        output.slots.rows[build(output).result.position].type = named("flag").signature.result;
    });
});

test("P1 signatures have a result binding with the right mode and input positions", () => {
    const program = references();
    corrupt(program, (rows, named, beyond) => {
        named("flag").signature.origins = beyond;
    });
    corrupt(program, (rows, named) => {
        named("flag").signature.origins = named("fn").signature.origins;
    });
    corrupt(program, (rows, named) => {
        named("plus").signature.receiver = true;
    });
    corrupt(program, (rows, named) => {
        named("fn").signature.content.access.label = "invalid";
    });
});

test("P1 the signature of an uncalled requirement still takes its own receiver", () => {
    const program = candidate(`
        interface Shape { area(): int32; }
        export function flag(x: Shape): boolean { return true; }
    `);
    corrupt(program, (rows, named) => {
        const inputs = rows.requirements.rows[0].signature.inputs;
        rows.inputs.rows[rows.pool.positions.rows[inputs.first]].type = named("flag").signature.result;
    });
    corrupt(program, (rows, named, beyond) => {
        rows.requirements.rows[0].signature.result = beyond;
    });
    corrupt(program, rows => {
        rows.requirements.rows[0].signature.receiver = false;
    });
});

test("P1 origins include the pattern source and the use of each capture", () => {
    const program = references();
    damage(program, "flag", rows => {
        rows.operations.rows[0].origin.patternSource = { position: 50000 };
    });
    damage(program, "fn", rows => {
        rows.captures.rows[0].use.node = { position: 50000 };
    });
    corrupt(program, (rows, named, beyond) => {
        rows.moduleConstants.facts[0].origin.node = beyond;
    });
});

test("P1 requires a value before a lend, read or take even without cleanup", () => {
    const program = candidate(`
        function pair(a: mut<int32>, b: mut<int32>): void { a += 1; b += 2; }
        export function edit(): void { let a = 1; let b = 2; pair(a, b); }
        export function join(c: boolean): int32 { let a = 1; let b = 2; if (c) b = 3; return b; }
        function inc(a: int32): int32 { return a + 1; }
        export function consume(a: int32, b: int32): int32 { return inc(a) + inc(b); }
    `);
    for (const name of ["edit", "join"]) {
        damage(program, name, rows => {
            // Redirect only the initializer. At the join, just one branch now supplies b.
            const [a, b] = rows.places.rows;
            assert.notDeepEqual(a.root, b.root);
            b.root = a.root;
        });
    }
    damage(program, "consume", (rows, facts) => {
        // Use the first temporary again in the second call, keeping its use row in sync.
        const [first, second] = rows.taken.rows;
        const takes = facts.uses.rows.filter(use => use.action.label === "Take");
        assert.deepEqual(takes[1].subject, second);
        rows.taken.rows[1] = first;
        takes[1].subject = first;
    });
});

test("P2 and P6 reject setting or clearing an unrelated presence flag", () => {
    const program = candidate(`
        class Item { constructor() {} @drop end(this: mut<Item>): void {} }
        function mark(): void {}
        function take(v: owned<Item>): void {}
        export function f(c: boolean, v: owned<Item>): void { if (c) take(move(v)); mark(); }
    `);
    damage(program, "f", (_, facts) => {
        const action = facts.changes.rows.find(row => row.at.value.position < facts.actions.rows.length);
        action.at.value.position = facts.actions.rows.length;
    });
    damage(program, "f", (_, facts) => {
        const start = facts.changes.rows.find(row => row.at.value.position >= facts.actions.rows.length);
        start.at.value.position = facts.starts.rows.length;
    });
    for (const value of [true, false]) {
        damage(program, "f", (rows, facts) => {
            const mark = rows.operations.rows.findIndex(
                ({ operation: { value: op } }) => op.target && op.inputs.count === 0,
            );
            const cut = facts.starts.rows.findIndex(
                ({ site: { value: site } }) => site.operation?.position === mark && site.way?.label === "completed",
            );
            assert.ok(mark >= 0 && cut >= 0);
            assert.equal(facts.flags.rows.length, 1);
            const flag = facts.flags.rows[0];
            const pool = facts.pool.positions.rows;
            const prior = pool.slice(flag.changes.first, flag.changes.first + flag.changes.count);
            assert.equal(prior.length, 2);
            // Keep both real clears. True ends the moved owner twice, false loses the other end.
            const clears = prior.map(id => facts.changes.rows[id]);
            const extra = structuredClone(clears.find(row => row.at.value.position >= facts.actions.rows.length));
            assert.ok(extra && !extra.value);
            extra.at.value.position = cut;
            extra.value = value;
            flag.changes.first = pool.length;
            pool.push(...prior, facts.changes.rows.push(extra) - 1);
            flag.changes.count += 1;
        });
    }
});

test("P3 every saved grant belongs to the live holder at that suspension", () => {
    const program = candidate(`
        class View { n: borrow<int32,x>; constructor(x: int32) { this.n = x; } }
        async function pause(): Task<int32> { return 2; }
        export async function read(x: int32): Task<int32> {
            const v = new View(x);
            const n = await pause();
            return v.n + n;
        }
        export async function both(x: int32, y: int32): Task<int32> {
            const v = new View(x);
            const w = new View(y);
            const n = await pause();
            return v.n + n + w.n;
        }
    `);
    // Keep every backing in the frame. Remove only the link on one side.
    for (const side of [0, 1]) {
        damage(program, "read", (_, facts) => {
            const loans = facts.live.rows.filter(row => row.supports.count > 0);
            assert.deepEqual(
                loans.map(row => row.supports.count),
                [1, 1],
            );
            loans[side].supports.count = 0;
        });
    }
    damage(program, "both", (_, facts) => {
        const loans = facts.live.rows.filter(row => row.supports.count > 0);
        assert.equal(loans.length, 4);
        const [v, w] = loans;
        [v.supports, w.supports] = [w.supports, v.supports];
    });
});

test("P3 a wait in a finalizer keeps just the loans needed on each arrival", () => {
    const program = candidate(`
        class View { n: borrow<int32,x>; constructor(x: int32) { this.n = x; } }
        async function pause(): Task<int32> { return 2; }
        export async function one(v: owned<View>, c: owned<boolean>): Task<int32> {
            const x: int32 = 1;
            try { if (c) return 2; v = new View(x); } finally { await pause(); }
            return v.n;
        }
        export async function both(c: owned<boolean>): Task<int32> {
            const x: int32 = 1;
            const y: int32 = 2;
            let v = new View(x);
            let s: int32 = 0;
            try { if (c) return 2; v = new View(y); }
            finally { await pause(); s = v.n + x + y; }
            return s;
        }
    `);
    damage(program, "one", (_, facts) => {
        // Only fallthrough needs v. The operation lists that same grant once.
        const loans = facts.live.rows.filter(row => row.supports.count > 0);
        assert.equal(facts.frames.rows.length, 2);
        assert.deepEqual(
            loans.map(row => row.supports.count),
            [1, 1],
        );
        for (const row of loans) {
            row.supports.count = 0;
        }
    });
    damage(program, "both", (_, facts) => {
        // Keep both backing slots, the holder and the union. Exchange just the arrivals.
        const loans = facts.live.rows.filter(row => row.supports.count > 0);
        assert.deepEqual(
            loans.map(row => row.supports.count),
            [1, 1, 2],
        );
        const [a, b] = loans;
        assert.deepEqual(a.place, b.place);
        [a.supports, b.supports] = [b.supports, a.supports];
    });
});

test("P1 checks an element on the same path, collection and index before use", () => {
    const program = candidate(`
        export function two(xs: int32[], i: uint32, j: uint32): int32 { return xs[i] + xs[j]; }
        export function lists(xs: int32[], ys: int32[]): int32 { return xs[1] + ys[1]; }
        export function same(xs: int32[]): int32 { return xs[1] + xs[1]; }
        export function pattern(xs: int32[]): int32 { const [a, b = 5] = xs; return a + b; }
        export function branch(xs: int32[], c: boolean): int32 { return c ? xs[1] : xs[1]; }
        export function fixed(xs: int32[3], i: uint32): int32 { const k: uint32 = 1; return xs[k] + xs[2] + xs[i]; }
        export function loop(xs: int32[]): int32 { let sum = 0; for (const x of xs) sum += x; return sum; }
    `);
    function elements(rows) {
        return rows.steps.rows.map(step => step.value).filter(step => step.bound !== undefined);
    }
    for (const wrong of [null, 0, "end", "earlier"]) {
        damage(program, "two", rows => {
            const [a, b] = elements(rows);
            b.bound = wrong === "earlier" ? a.bound : wrong === "end" ? rows.operations.rows.length : wrong;
        });
    }
    for (const name of ["lists", "branch"]) {
        damage(program, name, rows => {
            const [a, b] = elements(rows);
            // Hold the index identity fixed to isolate collection identity and dominance.
            b.index = a.index;
            b.bound = a.bound;
        });
    }
    damage(program, "same", rows => {
        const [a, b] = elements(rows);
        a.index = b.index;
        a.bound = b.bound;
    });
    damage(program, "pattern", rows => {
        const [first, second] = elements(rows);
        assert.equal(second.bound, null);
        const check = rows.operations.rows.find(row => row.operation.value.relation?.label === "less");
        check.operation.value.left = first.index;
    });
    damage(program, "fixed", rows => {
        const [known, literal, dynamic] = elements(rows);
        assert.equal(known.bound, null);
        assert.equal(literal.bound, null);
        assert.notEqual(dynamic.bound, null);
        dynamic.bound = null;
    });
    damage(program, "two", rows => {
        const [, b] = elements(rows);
        const second = rows.operations.rows[b.bound].operation.value;
        second.comparison = { inclusive: true };
    });
});

test("P1 validates every step from the type of its parent", () => {
    const program = candidate(`
        class A { a: int32; b: boolean; constructor() { this.a = 1; this.b = true; } }
        class B { b: boolean; a: int32; constructor() { this.b = false; this.a = 2; } }
        export function field(x: A): int32 { return x.a; }
        export function both(x: A | B): int32 { return x.a; }
        export function arm(x: A | null): int32 { return x === null ? 0 : x.a; }
        class Box { value: A; constructor() { this.value = new A(); } }
        export function payload(x: Box): int32 { return x.value.a; }
    `);
    damage(program, "field", rows => {
        rows.steps.rows.find(s => s.value.position === 0).value.position = 1;
    });
    damage(program, "both", rows => {
        const [a, b] = rows.members.rows;
        assert.notEqual(a.position, b.position);
        a.position = b.position;
    });
    for (const name of ["field", "arm", "payload"]) {
        damage(program, name, rows => {
            // Keep the terminal type intact. Change the step before the field.
            const path = rows.places.rows.find(p => p.steps.count > 1);
            const position = rows.pool.positions.rows[path.steps.first + path.steps.count - 2];
            const prior = rows.steps.rows[position].value;
            assert.notDeepEqual(prior.type, path.type);
            prior.type = path.type;
        });
    }
});

test("a coalesced literal must decide presence with its own active arm or the corresponding boolean", () => {
    for (const [type, fallback] of [
        ["boolean", "true"],
        ["int32", "0"],
    ]) {
        const program = candidate(`
            function empty(): ${type} | null { return null; }
            export function run(): ${type} { return comptime(empty()) ?? ${fallback}; }
        `);
        damage(program, "run", rows => {
            const choice = rows.operations.rows.find(row => row.operation.value.test).operation.value;
            const literals = rows.state.value.expressions.filter(row => row.kind.value.constant);
            assert.equal(literals.length, 2);
            // true has the wrong truth value. Integer zero has the right bits but the wrong type.
            const given = rows.operations.rows.find(
                row => row.operation.value.value?.value?.position === literals[1].kind.value.constant.position,
            );
            choice.test = structuredClone(given.operation.value.value);
        });
        damage(program, "run", rows => {
            const question = rows.operations.rows.find(row => row.operation.value.arms).operation.value;
            assert.equal(question.arms.count, 1);
            const absence = program.rows.constants.rows.find(
                row => row.value.type && Object.keys(row.value).length === 1,
            );
            rows.pool.positions.rows[question.arms.first] = absence.value.type.position;
        });
    }
});

test("a spread can widen a field only at its own projection", () => {
    const program = candidate(`
        type Record = { id: int32, nick: string | null };
        export function run(): string {
            const input = { id: 1, nick: "b" };
            const output: Record = { ...input };
            return output.nick ?? "-";
        }
    `);
    damage(program, "run", rows => {
        const conversion = rows.operations.rows.findIndex(row => row.operation.value.from && row.operation.value.to);
        assert.ok(conversion >= 0);
        const tree = rows.state.value;
        // The spread owns the conversion. The read of the field has the type before it.
        const from = rows.operations.rows[conversion].operation.value.from.position;
        const field = tree.expressions.find(row => row.type.position === from && row.kind.value.part).kind.value.part
            .value;
        assert.equal(field.position, 1);
        field.position = 0;
    });
});

const choices = `
    class A { x: int32; constructor() { this.x = 5; } }
    class B { y: int32; constructor() { this.y = 7; } }
    function first(on: boolean): A | null { return on ? new A() : null; }
`;

function runRows(program) {
    assert.equal(client.valid(program), true);
    return program.rows.instances.facts.find(row => row.name === "run").code.body.rows;
}

function armConversion(rows, child) {
    const tree = rows.state.value;
    const cast = tree.expressions[child.expression.position];
    const operand = cast.kind.value.value;
    assert.equal(cast.kind.value.numeric, null);
    assert.equal(cast.kind.value.delivery, null);
    const input = tree.expressions[operand.expression.position];
    const conversions = tree.links.flatMap(({ point }, index) =>
        point.node.value.position === child.expression.position && point.phase === operand.take.phase
            ? [rows.operations.rows[index].operation.value]
            : [],
    );
    assert.equal(conversions.length, 1);
    assert.deepEqual(conversions[0].from, input.type);
    assert.deepEqual(conversions[0].to, cast.type);
    return input.kind.value;
}

test("coalescing observes one call and converts only an expanded present payload", () => {
    for (const result of ["A", "A | null", "A | B", "A | B | null"]) {
        const expanded = result.includes("B");
        const program = candidate(
            choices +
                `
            function second(): ${result} { return new ${expanded ? "B" : "A"}(); }
            export function run(on: boolean): ${result} {
                const value = first(on) ?? second();
                return move(value);
            }
        `,
        );
        const rows = runRows(program);
        const expressions = rows.state.value.expressions;
        const form = child => expressions[child.expression.position].kind.value;
        const calls = expressions.filter(row => row.kind.value.invoke);
        assert.equal(calls.length, 2);
        const branch = expressions.find(row => row.kind.value.yes || row.kind.value.fallback).kind.value;
        if (expanded) {
            assert.ok(form(branch.test).types);
            assert.ok(form(form(branch.test).value).invoke);
            const payload = armConversion(rows, branch.yes);
            assert.ok(payload.part.value.type);
            assert.ok(form(payload.base).root);
            assert.ok(form(branch.no).invoke);
            damage(program, "run", body => {
                const all = body.state.value.expressions;
                const select = all.find(row => row.kind.value.yes).kind.value;
                const cast = all[select.yes.expression.position];
                cast.type = all[cast.kind.value.value.expression.position].type;
            });
        } else {
            assert.ok(form(branch.left).invoke);
            assert.ok(form(branch.fallback).invoke);
        }
    }
});

test("the present payload of a bare coalescence has its own acquisition", () => {
    const program = candidate(
        choices +
            `
        export function run(on: boolean): A {
            return first(on) ?? new A();
        }
    `,
    );
    const row = rows => rows.state.value.expressions.find(item => item.kind.value.fallback);
    const join = row(runRows(program)).kind.value;
    assert.ok(join.acquire);
    assert.notDeepEqual(join.acquire, join.left.decision);
    for (const replace of [() => null, value => value.left.decision, value => value.fallback.take]) {
        damage(program, "run", rows => {
            const value = row(rows).kind.value;
            value.acquire = replace(value);
        });
    }
});

test("a bare coalescence cannot silently add an alternative to the present payload", () => {
    const program = candidate(
        choices +
            `
        export function run(on: boolean): A | B | null {
            const chosen = first(on) ?? new A();
            return move(chosen);
        }
    `,
    );
    damage(program, "run", rows => {
        const join = rows.state.value.expressions.find(row => row.kind.value.fallback);
        const result = program.rows.instances.facts.find(row => row.name === "run").signature.result;
        assert.notDeepEqual(join.type, result);
        join.type = result;
    });
});

test("narrower fallback, distinct conditional arms and conditional store own their conversions", () => {
    const program = candidate(
        choices +
            `
        function wide(on: boolean): A | B | null { return on ? new B() : null; }
        export function run(on: boolean): A | B {
            const value = wide(on) ?? new A();
            return move(value);
        }
    `,
    );
    const rows = runRows(program);
    const bare = rows.state.value.expressions.find(row => row.kind.value.fallback);
    assert.ok(armConversion(rows, bare.kind.value.fallback));
    const conditional = runRows(
        candidate(
            choices +
                `
        export function run(on: boolean): A | B { return on ? new A() : new B(); }
    `,
        ),
    );
    const branch = conditional.state.value.expressions.find(row => row.kind.value.yes).kind.value;
    armConversion(conditional, branch.yes);
    armConversion(conditional, branch.no);
    const store = runRows(
        candidate(
            choices +
                `
        export function run(on: boolean): A | B | null {
            let value: A | B | null = first(on);
            value ??= new B();
            return move(value);
        }
    `,
        ),
    );
    const assignment = store.state.value.statements.find(row => row.kind.value.condition?.presence);
    armConversion(store, assignment.kind.value.value);
});

test("raw protected children leave both offer decisions to selection", () => {
    const program = candidate(
        'export function* run(on: owned<boolean>): Sequence<int32> { try { yield 1; if (on) throw new Error("x"); } catch { yield 2; } finally {} }',
    );
    const code = program.rows.instances.facts.find(row => row.name === "run").code;
    const block = code.body.rows.state.value.statements.find(row => row.kind.value.finalizer);
    assert.deepEqual([block.kind.value.offers.body, block.kind.value.offers.handler], [false, false]);
});

test("raw protected children cannot claim a selected offer", () => {
    for (const part of ["body", "handler"]) {
        const program = candidate(
            'export function run(): int32 { try { throw new Error("x"); } catch { return 1; } finally {} }',
        );
        damage(program, "run", rows => {
            const block = rows.state.value.statements.find(row => row.kind.value.finalizer);
            assert.equal(block.kind.value.offers[part], false);
            block.kind.value.offers[part] = true;
        });
    }
});

test("a store requires its recorded destination and rejects a different place from its write", () => {
    const program = candidate(`
        export function run(a: int32, b: int32): int32 { let x = a; x = b; return x; }
    `);
    const store = rows => rows.state.value.statements.find(row => row.kind.value.replace);
    assert.ok(store(runRows(program)).destination);
    damage(program, "run", rows => {
        store(rows).destination = null;
    });
    damage(program, "run", rows => {
        const row = store(rows);
        const selected = rows.places.rows[row.destination.position];
        const other = rows.places.rows.findIndex(place => place.root.value.position !== selected.root.value.position);
        assert.ok(other >= 0);
        row.destination = { position: other };
    });
});

function attachment(program, source, text, instance = "app", module = "entry.ts") {
    const start = source.indexOf(text);
    assert.ok(start >= 0, text);
    return client.sourceComments(program, instance, module, start, start + text.length);
}

function commentsAt(program, source, text, instance, module) {
    return attachment(program, source, text, instance, module).items.map(({ doc, trailing, lines }) => [
        doc,
        trailing,
        [...lines],
    ]);
}

test("source gaps survive without comments and collapse at a statement", () => {
    for (const newline of ["\n", "\r\n", "\r", "\u2028", "\u2029"]) {
        const source = [
            "export function run(n: int32): int32 {",
            "    let result = n;",
            "    result += 1;",
            "  \t",
            "",
            "    result += 2;",
            "    return result;",
            "}",
        ].join(newline);
        const program = candidate(source);
        assert.equal(attachment(program, source, "result += 1;").blankBefore, false);
        const group = attachment(program, source, "result += 2;");
        assert.equal(group.blankBefore, true, JSON.stringify(newline));
        assert.deepEqual([...group.items], []);
        assert.equal(attachment(program, source, "return result;").blankBefore, false);
        assert.equal(attachment(program, source, "result += 2;", "other").blankBefore, false);
    }
});

test("a gap belongs to the first leading comment or the statement and never to a literal interior", () => {
    const source = [
        "export function run(n: int32): int32 {",
        "    let result = n; // line",
        "",
        "    // read",
        "    // twice",
        "    result += 1; // last",
        "    /* inside",
        "",
        "       paragraph */",
        "    result += 2;",
        "    // one",
        "",
        "    result += 3;",
        "    const label = `first",
        "",
        "last`;",
        "    return result;",
        "}",
    ].join("\r\n");
    const program = candidate(source);
    const group = attachment(program, source, "result += 1;");
    assert.equal(group.blankBefore, true);
    assert.deepEqual(
        group.items.map(note => [note.trailing, note.lines[0]]),
        [
            [false, "read"],
            [false, "twice"],
            [true, "last"],
        ],
    );
    assert.equal(attachment(program, source, "result += 2;").blankBefore, false);
    assert.equal(attachment(program, source, "result += 3;").blankBefore, false);
    assert.equal(attachment(program, source, "return result;").blankBefore, false);
});

test("source comments follow declarations, their names, parameters and statements", () => {
    const source = [
        "/**",
        " * Find 🌍",
        " *",
        " *   Keep indentation.",
        " */",
        "export function locate(",
        "    /// Coordinate",
        "    coord: int32",
        "): int32 {",
        "    // Computed here",
        "    return coord; // Result",
        "}",
    ].join("\r\n");
    const program = candidate(source);
    const docs = [[true, false, ["Find 🌍", "", "  Keep indentation."]]];
    assert.deepEqual(commentsAt(program, source, "locate"), docs);
    assert.deepEqual(commentsAt(program, source, source.slice(source.indexOf("export"))), docs);
    assert.deepEqual(commentsAt(program, source, "coord"), [[true, false, ["Coordinate"]]]);
    assert.deepEqual(commentsAt(program, source, "return coord;"), [
        [false, false, ["Computed here"]],
        [false, true, ["Result"]],
    ]);
    assert.deepEqual(commentsAt(program, source, "locat"), []);
    assert.deepEqual(commentsAt(program, source, "locate", "other"), []);
    assert.deepEqual(commentsAt(program, source, "locate", "app", "other.ts"), []);
});

test("source comments keep field documentation and ordinary comments in order", () => {
    const source =
        "// First\n/** Second */\nexport class Point {\n  /** Distance */\n  distance: int32;\n  constructor() { this.distance = 0; }\n}";
    const program = candidate(source);
    assert.deepEqual(commentsAt(program, source, "Point"), [
        [false, false, ["First"]],
        [true, false, ["Second"]],
    ]);
    assert.deepEqual(commentsAt(program, source, "distance"), [[true, false, ["Distance"]]]);
});

test("source comments ignore directives and strings and survive speculative parsing once", () => {
    const source = [
        "// @ts-ignore",
        "// prettier-ignore",
        "export function label(): string { return '// hidden'; }",
        "export function compare(x: int32, y: int32): boolean {",
        "    return x < /* one */ y && y > 0;",
        "}",
        "//# sourceMappingURL=skip",
    ].join("\n");
    const program = candidate(source);
    assert.deepEqual(commentsAt(program, source, "label"), []);
    assert.deepEqual(commentsAt(program, source, "return '// hidden';"), []);
    assert.deepEqual(commentsAt(program, source, "compare"), []);
    assert.deepEqual(commentsAt(program, source, "return x < /* one */ y && y > 0;"), [[false, true, ["one"]]]);
});

test("a final comment inside a class follows its last member without crossing the closing brace", () => {
    const source = [
        "export class End {",
        "    constructor() {}",
        "    // Inside",
        "}",
        "/** Outside */",
        "export function after(): void {}",
    ].join("\n");
    const program = candidate(source);
    assert.deepEqual(commentsAt(program, source, "constructor() {}"), [[false, true, ["Inside"]]]);
    assert.deepEqual(commentsAt(program, source, "End"), []);
    assert.deepEqual(commentsAt(program, source, "after"), [[true, false, ["Outside"]]]);
});

function cells() {
    return candidate(`
        class Cell { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Cell>): void {} }
        function get<T>(x: owned<T>): T { return move(x); }
        export function count(n: int32): int32 {
            let cell = new Cell(n);
            if (n > 0) { cell.n += 1; }
            return get(cell.n);
        }`);
}

test("a valid type id cannot replace a different occurrence's result", () => {
    const program = cells();
    const code = program.rows.instances.facts.find(row => row.name === "count").code;
    const expressions = code.body.rows.state.value.expressions;
    const cell = expressions[0].type;
    const integer = code.body.rows.slots.rows[0].type;
    assert.notEqual(cell.position, integer.position);
    for (const [i, expression] of expressions.entries()) {
        damage(program, "count", rows => {
            rows.state.value.expressions[i].type = structuredClone(
                expression.type.position === cell.position ? integer : cell,
            );
        });
    }
});

test("a repeated test reads just its verified alternatives", () => {
    const program = candidate(
        choices +
            `
        export function pick(item: A | B | string): int32 {
            if (is<string>(item)) return 0;
            if (is<A>(item)) return item.x;
            return item.y;
        }`,
    );
    damage(program, "pick", rows => {
        const expressions = rows.state.value.expressions;
        const tests = expressions.filter(
            row => Array.isArray(row.kind.value?.types) && row.kind.value.value?.expression,
        );
        assert.equal(tests.length, 2);
        const read = expressions[tests[1].kind.value.value.expression.position];
        read.type = structuredClone(tests[1].type);
    });
});

test("a binding points back to its introduction in this body", () => {
    const program = cells();
    damage(program, "count", rows => {
        rows.owner = { serial: 50000 };
    });
    for (const absent of [true, false]) {
        damage(program, "count", rows => {
            const tree = rows.state.value;
            tree.bindings.find(local => local.declaration !== null).declaration = absent ? null : tree.root;
        });
    }
});

test("anonymous declarations keep their site without acquiring a name", () => {
    const program = candidate(`
        class Value { n: int32; constructor(n: int32) { this.n = n; } }
        class Holder {
            inner: Value;
            constructor(n: int32) { this.inner = new Value(n); }
            [operators.deref](this: Holder): borrow<Value, this> { return this.inner; }
            [operators.derefMut](this: mut<Holder>): mut<Value, this> { return this.inner; }
        }
        export function run(n: int32): int32 {
            let box = new Holder(n);
            box.value.n = 7;
            return box.value.n;
        }`);
    damage(program, "run", rows => {
        const tree = rows.state.value;
        const hidden = tree.bindings.find(b => b.declaration && rows.slots.rows[b.slot.position].name === null);
        assert.ok(hidden);
        assert.equal(tree.statements[hidden.declaration.position].kind.value.binding.position, hidden.binding.position);
        hidden.declaration = null;
    });
});

test("the pending error belongs to the protect, independently of the catch", () => {
    for (const clause of ["", "catch { n += 1; }", "catch (e) { n += 1; }"]) {
        const program = candidate(`export function run(x: int32): int32 {
            let n = x;
            try { if (n === 0) { throw new Error("zero"); } } ${clause} finally { n += 2; }
            return n;
        }`);
        damage(program, "run", rows => {
            const tree = rows.state.value;
            const at = tree.statements.findIndex(s => s.kind.value?.finalizer != null);
            const stmt = tree.statements[at].kind.value;
            assert.equal(tree.bindings[stmt.pending.position].declaration.position, at);
            stmt.pending = stmt.handler?.error ?? null;
        });
    }
});

test("publication accounts for every use, release and indexed declaration", () => {
    const program = cells();
    for (const field of ["uses", "releases"]) {
        damage(program, "count", (_, facts) => {
            const rows = facts[field].rows;
            assert.ok(rows.length);
            rows.push(structuredClone(rows[0]));
        });
    }
    for (const field of ["classes", "cleanups"]) {
        corrupt(program, rows => {
            const list = rows[field].rows;
            assert.ok(list.length);
            list.push(structuredClone(list[0]));
        });
    }
});
