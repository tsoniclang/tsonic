import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/publication.tsonic.ts", { roots: ["src/index.ts"] }); });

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
    client.addModule(project, "app", "entry.ts", Buffer.from(source));
    client.addRoot(project, "app", "entry.ts");
    const result = client.checkSource(project);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.program);
    return result.program;
}

function damage(program, name, change) {
    const copy = structuredClone(program);
    assert.equal(client.valid(copy), true);
    const code = copy.rows.instances.facts.find(row => row.name === name).code;
    change(code.body.rows, code.facts);
    assert.equal(client.valid(copy), false, name);
}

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
            const mark = rows.operations.rows.findIndex(({ operation: { value: op } }) => op.target && op.inputs.count === 0);
            const cut = facts.starts.rows.findIndex(({ site: { value: site } }) =>
                site.operation?.position === mark && site.way?.label === "completed");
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
            assert.deepEqual(loans.map(row => row.supports.count), [1, 1]);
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
        assert.deepEqual(loans.map(row => row.supports.count), [1, 1]);
        for (const row of loans) row.supports.count = 0;
    });
    damage(program, "both", (_, facts) => {
        // Keep both backing slots, the holder and the union. Exchange just the arrivals.
        const loans = facts.live.rows.filter(row => row.supports.count > 0);
        assert.deepEqual(loans.map(row => row.supports.count), [1, 1, 2]);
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
        export function fixed(xs: int32[3], k: Index<3>, i: uint32): int32 { return xs[k] + xs[2] + xs[i]; }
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
        const [finite, literal, dynamic] = elements(rows);
        assert.equal(finite.bound, null);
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
