import assert from "node:assert/strict";
import { before, test } from "node:test";
import { bodyClient, compileEntries, readBody } from "./bodies.mjs";
import { addExecutor, addFrame } from "./entry/executor.mjs";

let api;
before(async () => {
    api = await bodyClient([
        "test/program/bodies/phase.tsonic.ts",
        "test/program/bodies/variants.tsonic.ts",
        "test/program/bodies/read.tsonic.ts",
    ]);
});

function compile(text, driver = null) {
    const select = compileEntries(api, text, driver);
    return (name = "run") => ({ ...readBody(api, select(name)), source: text });
}

function decision(body, test) {
    assert.ok(test.decision);
    assert.ok(api.decided(body.event(test.decision)));
    return body.expression(test);
}

function loops(body) {
    return body.named("loop").map(({ value }) => {
        if (value.test === null) {
            return null;
        }
        const test = decision(body, value.test);
        body.event(value.onContinue);
        body.event(value.onBreak);
        return { after: value.testAfterBody, test, step: value.step };
    });
}

test("each else-if test and its default retain source order, including repeated keys", () => {
    const select = compile(`
        function side(x: int32): int32 { return x; }
        export function run(x: int32): int32 {
            if (x === 5) return 1; else if (4 === x) return 2; else if (x === 2) return 3; else return 4;
        }
        export function stop(x: int32): int32 {
            if (x === 1) return 5; else if (x === 2) return 6; else if (side(x) === 3) return 7; else return 8;
        }
        export function two(x: int32, y: int32): int32 {
            if (x === 1) return 1; else if (y === 2) return 2; else return 3;
        }
        export function duplicate(x: int32): int32 {
            if (x === 5) return 1; else if (x === 5) return 2; else return 3;
        }
        export function text(x: string): int32 {
            if (x === "a") return 1; else if (x === "b") return 2; else return 3;
        }
        export function tags(x: string | int32 | boolean): int32 {
            if (is<string>(x)) return 1; else if (is<int32>(x)) return 2; else return 3;
        }
    `);
    for (const [name, expected] of Object.entries({
        run: ["x === 5", "4 === x", "x === 2"],
        stop: ["x === 1", "x === 2", "side(x) === 3"],
        two: ["x === 1", "y === 2"],
        duplicate: ["x === 5", "x === 5"],
        text: ['x === "a"', 'x === "b"'],
        tags: ["is<string>(x)", "is<int32>(x)"],
    })) {
        const body = select(name);
        const branches = body.named("branch");
        assert.equal(branches.length, expected.length, name);
        const tests = branches.map(({ value }) => {
            assert.ok(value.no);
            assert.notEqual(value.yes.position, value.no.position);
            return decision(body, value.test);
        });
        assert.equal(new Set(tests.map(row => row.position)).size, expected.length);
        assert.deepEqual(
            tests.map(test => body.source.slice(test.row.site.start, test.row.site.end)),
            expected,
        );
        assert.equal(body.named("return").length, expected.length + 1);
        assert.equal(body.named("call").length, name === "stop" ? 1 : 0);
    }
});

test("while and do-while place their test on opposite sides of the body", () => {
    const select = compile(`
        export function before(a: int32, b: int32): int32 {
            let n = a;
            while (n < b) n += 1;
            return n;
        }
        export function after(a: int32, b: int32): int32 {
            let n = a;
            do { n += 1; if (n === 3) continue; } while (n < b);
            return n;
        }`);
    assert.deepEqual(
        loops(select("before")).map(test => test.after),
        [false],
    );
    assert.deepEqual(
        loops(select("after")).map(test => test.after),
        [true],
    );
});

test("traversal exhaustion and a break in an unconditional loop do not invent tests", () => {
    const select = compile(`
        export function each(xs: int32[]): int32 {
            let n: int32 = 0;
            for (const x of xs) n += x;
            return n;
        }
        export function stop(a: int32): int32 {
            let n = a;
            for (;;) { n += 1; if (n > 3) break; }
            return n;
        }`);
    const each = select("each");
    assert.equal(each.named("traversal").length, 1);
    assert.deepEqual(loops(each), []);
    const stop = select("stop");
    assert.deepEqual(loops(stop), [null]);
    assert.equal(stop.named("branch").length, 1);
});

test("a suspended test keeps its request and resume", () => {
    const body = compile(
        `
        async function more(): Task<boolean> { return false; }
        export async function run(): Task<int32> {
            let n: int32 = 0;
            while (await more()) n += 1;
            return n;
        }`,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )();
    const [{ test }] = loops(body);
    assert.equal(test.name, "wait");
    const wait = test.value.waiting;
    assert.equal(body.event(wait.point).reachable, true);
    assert.notDeepEqual(wait.pending, wait.resume);
    assert.ok(wait.cases.length > 0);
});

test("a failing test keeps the division and its failure inside the protected body", () => {
    const body = compile(`
        export function run(a: int32): int32 {
            let n: int32 = 0;
            try { while (10 / a > n) n += 1; } catch (e) { return -1; }
            return n;
        }`)();
    assert.equal(loops(body)[0].test.name, "compare");
    assert.ok(body.named("protected")[0].value.handler);
    assert.ok(body.named("scalar").some(row => row.events.some(event => api.hasFailure(event))));
});

test("counted, labelled and protected loops retain the original step and test", () => {
    const select = compile(`
        function more(n: int32): boolean { return n < 4; }
        export function zero(): int32 {
            let n = 5;
            while (n < 4) n += 1;
            return n;
        }
        export function tested(a: int32): int32 {
            let n = a;
            while (more(n)) n += 1;
            return n;
        }
        export function steps(n: int32): int32 {
            let sum = 0;
            for (let i = 0; i < n; i += 1) { if (i === 2) continue; sum += i; }
            return sum;
        }
        export function labelled(n: int32): int32 {
            let i = 0;
            outer: while (i < n) {
                for (;;) { if (i === 3) break outer; i += 1; break; }
            }
            return i;
        }
        export function replaced(n: int32): int32 {
            let i = 0;
            do {
                i += 1;
                try { continue; } finally { if (i === 3) break; }
            } while (i < n);
            return i;
        }`);
    assert.equal(loops(select("zero"))[0].after, false);
    assert.equal(loops(select("tested"))[0].test.name, "call");
    assert.ok(loops(select("steps"))[0].step);
    assert.equal(loops(select("labelled")).filter(Boolean).length, 1);
    const replaced = select("replaced");
    assert.equal(loops(replaced)[0].after, true);
    assert.ok(replaced.named("protected")[0].value.finalizer);
});

test("the temporary in a loop condition retains its cleanup on both outcomes", () => {
    const body = compile(`
        class Check {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Check>): void { this.n += 1; }
        }
        function more(x: Check): boolean { return x.n > 0; }
        export function run(): void {
            let n: int32 = 3;
            while (more(new Check(n))) n -= 1;
        }`)();
    const [{ test }] = loops(body);
    assert.equal(test.name, "call");
    const cleanup = api.cleanupOf(body.sample, false);
    assert.ok(cleanup.entries.some(entry => entry.start.value.position !== undefined));
    assert.equal(cleanup.entries.length, api.cleanupOf(body.sample, true).entries.length);
});

// Each call consumes all of its inputs at one handoff. Walk the independent
// source tree and compare it with the expression references, including calls
// that share a place but observe it at different times.
function calls(body, root) {
    const trace = [];
    const stack = [{ row: root, done: false }];
    const seen = new Set();
    while (stack.length !== 0) {
        const { row, done } = stack.pop();
        if (done) {
            trace.push(body.source.slice(row.row.site.start, row.row.site.end));
            continue;
        }
        assert.ok(!seen.has(row.position), "two parents shared an argument occurrence");
        seen.add(row.position);
        if (row.name !== "call") {
            continue;
        }
        const { handoff, invoke, inputs } = row.value;
        assert.equal(handoff.node.value.position, row.position);
        assert.equal(invoke.node.value.position, row.position);
        assert.ok(handoff.phase < invoke.phase);
        body.event(handoff);
        body.event(invoke);
        stack.push({ row, done: true });
        for (const input of inputs.toReversed()) {
            assert.deepEqual(input.handoff, handoff);
            body.event(input.observe);
            stack.push({ row: body.expression(input), done: false });
        }
    }
    return trace;
}

test("generated calls consume each completed prefix in left-to-right order", () => {
    const cases = [];
    for (let seed = 1; seed <= 64; seed++) {
        let state = seed;
        const trace = [];
        function expression(depth) {
            state = (Math.imul(1664525, state) + 1013904223) >>> 0;
            if (depth === 0 || (depth < 4 && (state & 3) === 0)) {
                return "x";
            }
            const name = (state & 8) === 0 ? "first" : "second";
            const text = name + "(" + expression(depth - 1) + ", " + expression(depth - 1) + ")";
            trace.push(text);
            return text;
        }
        cases.push({ name: "sample" + seed, text: expression(4), trace });
    }
    const source =
        `
function first(x: int32, y: int32): int32 { if (x === 0) throw new Error("x"); return y; }
function second(x: int32, y: int32): int32 { if (y === 0) throw new Error("y"); return x; }
` + cases.map(({ name, text }) => `export function ${name}(x: int32): int32 { return ${text}; }`).join("\n");
    const select = compile(source);
    for (const { name, trace } of cases) {
        const body = select(name);
        const result = body.named("return")[0].value.value;
        assert.deepEqual(calls(body, body.expression(result)), trace);
        assert.equal(body.named("call").length, trace.length);
        for (const call of body.named("call")) {
            assert.equal(api.hasFailure(body.event(call.value.invoke)), true);
        }
    }
});

test("layout demand includes expression types with no slot or place of their own", () => {
    const body = compile(`
        export function run(): int32 {
            let value: int32 | string | null = null;
            value ??= "ab";
            return is<string>(value) ? 2 : 1;
        }`)();
    const types = new Set(
        body.sample.selection.facts.demand.filter(row => row.reason === "Type").map(row => row.subject.value.position),
    );
    assert.ok(body.expressions.some(({ row }) => api.variantExpression(row.kind) === "Cast"));
    for (const { row } of body.expressions) {
        assert.ok(types.has(row.type.position), api.variantExpression(row.kind));
    }
});

test("only a discarded task call hands its result to a background start", () => {
    const select = compile(
        `
        async function wait(): Task<void> {}
        export function run(): void { wait(); }
        export function indirect(f: () => Task<void>): void { f(); }
        export function keep(): Task<void> { return wait(); }
        export function read(t: Task<void>): void { t; }`,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    );
    for (const name of ["run", "indirect"]) {
        const body = select(name);
        const evaluated = body.statements.filter(row => api.variantStatement(row.row.kind) === "Evaluate");
        assert.equal(evaluated.length, 1, name);
        const start = body.expression(evaluated[0].value.value);
        assert.equal(api.variantExpression(start.row.kind), "Start", name);
        assert.equal(start.value.background, true);
        const task = start.value.task;
        assert.equal(body.expression(task).name, "call");
        assert.equal(body.named("call").length, 1);
        assert.equal(task.handoff.node.value.position, start.position);
        assert.equal(api.phaseName(body.event(task.handoff).phase), "Handoff");
        assert.equal(api.variantAccess(task.access), "MoveValue");
    }
    for (const name of ["keep", "read"]) {
        assert.equal(
            select(name).expressions.some(row => api.variantExpression(row.row.kind) === "Start"),
            false,
            name,
        );
    }
});

test("closing an open call result preserves child delivery with and without a transfer", () => {
    for (const type of ["int32", "Task<void>"]) {
        const body = compile(
            `function use<T>(f: () => T): void { f(); }
             export function run(f: () => ${type}): void { use<${type}>(f); }`,
            (client, project) => {
                addExecutor(client, project);
                addFrame(client, project);
            },
        )();
        assert.equal(body.named("call").length, 1);
        const selected = api.textBody(body.sample.selection, "use", null);
        const block = api.textStatement(selected, selected.root).kind.value;
        const statement = api.textStatement(selected, block.children[0]);
        assert.equal(api.variantStatement(statement.kind), "Evaluate");
        const delivered = statement.kind.value.value;
        const result = api.textExpression(selected, delivered.expression);
        assert.equal(api.variantExpression(result.kind), type === "int32" ? "Call" : "Start");
        if (type === "Task<void>") {
            const start = result.kind.value;
            assert.equal(start.background, true);
            assert.equal(api.variantExpression(api.textExpression(selected, start.task.expression).kind), "Call");
        }
    }
});

test("taking a return slot preserves the copy or move at the original read", () => {
    const select = compile(`
        class Point implements Copy { n: int32; constructor(n: int32) { this.n = n; } }
        const point = new Point(2);
        export function get(): Point { return point; }
        export function fromLoan(p: Point): Point { return p; }
        export function fromOwner(p: owned<Point>): Point { return move(p); }
        export function fromArray(a: Point[], i: uint32): Point { return a[i]; }
    `);
    for (const name of ["get", "fromLoan", "fromArray", "fromOwner"]) {
        const body = select(name);
        const input = body.named("return")[0].value.value;
        assert.equal(api.variantAccess(input.access), name === "fromOwner" ? "MoveValue" : "CopyValue", name);
    }
});

test("a compound operator reads the previous value of its selected place before the right operand", () => {
    const body = compile(`
        class C {
            n: int32;
            constructor(n: int32) { this.n = n; }
            static [operators.add](a: int32, b: C): int32 { return a + b.n; }
        }
        export function run(): int32 { let c = 1; const d = new C(2); c += d; return c + d; }
    `)();
    const store = body.named("store")[0].value;
    assert.equal(store.condition, null);
    const { old, saved } = store.previous;
    assert.equal(api.phaseName(body.event(old).phase), "Observe");
    assert.ok(store.place.handoff.phase < old.phase && old.phase < store.replace.phase);
    const call = body.expression(store.value);
    const first = body.expression(call.value.inputs[0]);
    assert.equal(first.name, "read");
    assert.deepEqual(first.value.root.value, saved);
    assert.equal(api.bindingAt(body.sample, saved).mode.access.label, "Read");
    assert.notDeepEqual(saved, store.place.place.root.value);
});

test("a text extension keeps its old read distinct from an ordinary store", () => {
    const body = compile(`export function run(s: string): string {
        let text = ""; text = s; text += s; return text;
    }`)();
    const [plain, extension] = body.named("store").map(row => row.value);
    assert.equal(plain.previous, null);
    const { old, saved } = extension.previous;
    assert.equal(api.phaseName(body.event(old).phase), "Observe");
    const first = body.expression(body.expression(extension.value).value.parts[0]);
    assert.deepEqual(first.value.root.value, saved);
});

test("a compound expression reads the retained previous operand once and produces a fresh value", () => {
    const select = compile(`
        class All { list: string; constructor(s: string) { this.list = s; } }
        function g(): string { return "g"; }
        export function run(s: string): string { let result = s; result += g(); return result; }
        export function field(all: mut<All>, n: int32): void { all.list += \`\${n}\`; }
    `);
    for (const name of ["run", "field"]) {
        const body = select(name);
        const store = body.named("store")[0].value;
        const joined = body.expression(store.value);
        const first = joined.value.parts[0];
        assert.ok(store.place.place);
        assert.deepEqual(body.expression(first).value.root.value, store.previous.saved);
        assert.equal(first.save, null);
        assert.equal(joined.row.place, null);
        assert.equal(store.value.place, null);
        assert.equal(api.variantAccess(store.value.access), "MoveValue");
    }
});

test("an update installs its own computed result and keeps no anonymous source", () => {
    const body = compile(`export function run(x: mut<int32>, n: int32): void { x += n; }`)();
    const update = body.named("update")[0].value;
    const entries = api.cleanupOf(body.sample, true).entries;
    const writes = entries.map(row => row.install).filter(Boolean);
    assert.equal(writes.length, 1);
    assert.deepEqual(writes[0].at, update.install);
    assert.deepEqual(writes[0].destination, update.place.place);
    assert.equal(writes[0].source, null);
});

test("a conditional store keeps its selection when the replacement cannot return", () => {
    const select = compile(`
        function stop(): never { throw new Error("stop"); }
        export function run(x: int32 | null): int32 { let r = x; r ??= stop(); return r; }
        export function flag(x: boolean): boolean { let r = x; r &&= stop(); return r; }
    `);
    for (const name of ["run", "flag"]) {
        const body = select(name);
        const store = body.named("store")[0].value;
        assert.ok(store.condition);
        assert.equal(api.bindingAt(body.sample, store.place.place.root.value).name, "r");
        assert.deepEqual(store.place.place, body.expression(store.place).row.place);
    }
});

test("an owned spread supplies the discarded part as well as the installed part", () => {
    const body = compile(`
        class A { n: int32; constructor(n: int32) { this.n = n; } }
        export function run(): int32 {
            const p = { a: new A(1), b: new A(2) };
            const q = { ...move(p), b: new A(3) };
            return q.a.n * 10 + q.b.n;
        }
    `)();
    const groups = body.expressions
        .filter(row => api.variantExpression(row.row.kind) === "Construct")
        .flatMap(row => row.value.parts)
        .filter(part => api.variantConstruction(part) === "FieldGroup");
    assert.equal(groups.length, 1);
    const { fields, parts } = groups[0].value;
    assert.equal(fields.length, 1);
    assert.equal(parts.length, 2);
    assert.notDeepEqual(parts[0], parts[1]);
    const cleanup = api.cleanupOf(body.sample, true);
    const steps = cleanup.regions.flatMap(region => region?.form.value.ends ?? []);
    assert.ok(
        steps.some(
            end =>
                end.work.value.binding?.position === parts[1].position ||
                end.work.value.value?.root?.value.position === parts[1].position,
        ),
    );
});

test("a borrowed interface delivery retains its constructed referent", () => {
    const body = compile(`
        interface Shape { area(): int32; }
        class Rectangle implements Shape {
            side: int32;
            constructor(side: int32) { this.side = side; }
            area(): int32 { return this.side * this.side; }
        }
        function size(s: Shape): int32 { return s.area(); }
        export function run(): int32 { return size(new Rectangle(3)); }`)();
    const cast = body.expressions.find(row => api.variantExpression(row.row.kind) === "Cast");
    assert.ok(cast.value.delivery);
    const operand = cast.value.value;
    assert.equal(body.expression(operand).name, "call");
    assert.equal(api.variantAccess(operand.access), "Lend");
    assert.deepEqual(operand.save, operand.place.root.value);
});

test("a discarded owning result is saved for its end and an installed result for its replacement", () => {
    const select = compile(`
        class Token {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Token>): void { this.n = 0; }
        }
        function make(): Token { return new Token(1); }
        export function run(): void { let list: Token[] = [make()]; list.pop(); }
        export function discard(): void { make(); }
        export function replace(value: mut<Token>): void { value = make(); }
    `);
    for (const name of ["run", "discard"]) {
        const body = select(name);
        const operand = body.statements.find(row => api.variantStatement(row.row.kind) === "Evaluate").value.value;
        assert.equal(body.expression(operand).name, "call");
        assert.ok(operand.save);
        const cleanup = api.cleanupOf(body.sample, true);
        const ends = cleanup.regions.flatMap(region => region?.form.value.ends ?? []);
        assert.ok(ends.some(end => end.work.value.value?.root?.value.position === operand.save.position));
        if (name === "run") {
            const declaration = body.named("declare")[0].value;
            const initial = declaration.initial;
            assert.equal(initial.save, null);
            const receiver = body.expression(initial).value.receiver;
            assert.equal(api.bindingAt(body.sample, receiver).name, null);
            assert.notDeepEqual(receiver, declaration.binding);
            assert.ok(body.event(declaration.complete).reachable);
            // A declaration supplies its own initial value. Only a replacement needs Install.
            assert.equal(
                cleanup.entries.some(entry => entry.install),
                false,
            );
        }
    }
    const body = select("replace");
    const store = body.named("store")[0].value;
    const install = api.cleanupOf(body.sample, true).entries.find(entry => entry.install).install;
    assert.equal(body.expression(store.value).name, "call");
    assert.deepEqual(store.value.save, install.source.value);
    assert.deepEqual(store.place.place, install.destination);
});

test("a computed address supplies the same saved root to the store and the displaced owner’s end", () => {
    for (const nested of [false, true]) {
        const body = compile(`
            import { Block, edit } from "lang:storage";
            import { unsafe } from "lang:unsafe";
            class Item {
                n: int32;
                constructor(n: int32) { this.n = n; }
                @drop end(this: mut<Item>): void { this.n = 0; }
            }
            type Row = { key: int32; value: Item };
            type Outer = { row: Row };
            export function run(data: mut<Block<${nested ? "Outer" : "Row"}>>, at: uint32, value: owned<Item>): void {
                unsafe(() => edit(data, at))${nested ? ".row" : ""}.value = move(value);
            }`)();
        const store = body.named("store")[0].value;
        const place = store.place.place;
        let base = body.expression(store.place).value.base;
        if (nested) {
            base = body.expression(base).value.base;
        }
        assert.equal(body.expression(base).name, "call");
        assert.equal(body.named("call").length, 1);
        assert.equal(api.variantAccess(base.access), "SelectOnly");
        assert.deepEqual(base.save, place.root.value);
        assert.equal(base.observe.node.value.position, body.expression(base).position);
        const end = api
            .cleanupOf(body.sample, true)
            .generals.flatMap(plan => plan.steps)
            .filter(step => api.variantStep(step) === "Action" && api.variantWork(step.value.work) === "EndValue")
            .map(step => step.value.work.value.value)
            .find(location => location.root.value.position === base.save.position);
        assert.deepEqual(end, place);
    }
});

test("required list elements enter staging before either authored binding is acquired", () => {
    const body = compile(`
        class Item {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Item>): void { this.n = 0; }
        }
        export function run(xs: owned<Item[]>): int32 {
            const [a, , c] = move(xs);
            return a.n * 10 + c.n;
        }`)();
    const [pattern] = body.named("destructure");
    const checks = body.named("bound").map(row => row.value);
    assert.equal(pattern.value.parts.length, 3);
    assert.equal(pattern.value.parts[1].binding, null);
    assert.deepEqual(
        checks.map(check => check.index),
        [0, 2],
    );
    const stages = new Set();
    for (const check of checks) {
        const part = pattern.value.parts[check.index];
        const { staged, binding, acquire } = check.delivery;
        stages.add(staged.position);
        assert.deepEqual(part.binding, staged);
        assert.notDeepEqual(binding, staged);
        assert.equal(api.bindingAt(body.sample, staged).name, null);
        const target = api.bindingAt(body.sample, binding);
        assert.equal(target.name, check.index === 0 ? "a" : "c");
        assert.equal(target.declaration.position, pattern.position);
        assert.equal(api.phaseName(body.event(acquire).phase), "Acquire");
        assert.ok(check.check.phase < acquire.phase);
    }
    assert.equal(stages.size, 2);
});

test("lending a new value saves the owned backing at its construction, including an immediate mutable capture", () => {
    const closure = compile(`
        function change(k: mut<() => void>): void { k(); }
        export function run(): int32 {
            let n = 1;
            change((): void => { n = 2; });
            return n;
        }`)();
    const input = closure.named("call")[0].value.inputs[0];
    assert.equal(api.variantExpression(closure.expression(input).row.kind), "FunctionValue");
    assert.equal(api.variantAccess(input.access), "Lend");
    assert.deepEqual(input.save, input.place.root.value);
    assert.deepEqual(input.save, input.wholeBacking.root.value);
    const capture = closure.expression(input).value.captures[0];
    assert.equal(capture.save, null);
    assert.equal(api.bindingAt(closure.sample, capture.place.root.value).name, "n");

    const values = compile(`
        class Point { x: int32; constructor() { this.x = 1; } }
        function touch(p: Point): void { const n = p.x; }
        function make(): Point { return new Point(); }
        export function run(): void { let p = new Point(); touch(p); touch(new Point()); touch(make()); }`)();
    const inputs = values.named("call").flatMap(row => row.value.inputs);
    assert.equal(inputs.length, 3);
    assert.equal(inputs[0].save, null);
    for (const use of inputs.slice(1)) {
        assert.equal(api.variantAccess(use.access), "Lend");
        assert.deepEqual(use.save, use.wholeBacking.root.value);
        assert.deepEqual(use.save, use.place.root.value);
    }
});

test("a changed source stays observed before the handoff to a later call", () => {
    const body = compile(`
function change(n: mut<int32>): int32 { n += 1; return n; }
function pair(left: owned<int32>, right: owned<int32>): int32 { return left - right; }
export function run(input: int32): int32 {
    let n = input;
    return pair(n, change(n));
}`)();
    const call = body.expression(body.named("return")[0].value.value);
    assert.deepEqual(calls(body, call), ["change(n)", "pair(n, change(n))"]);
    const [first, second] = call.value.inputs;
    assert.notDeepEqual(first.observe, second.observe);
    assert.equal(body.expression(first).name, "read");
    assert.equal(first.last, false);
    assert.ok(first.save);
    assert.notDeepEqual(first.observe, first.handoff);
});

test("an arithmetic read keeps the copy made before a later operand changes the place", () => {
    const select = compile(`
function change(x: mut<int32>): int32 { x += 1; return x; }
export function run(x: mut<int32>): int32 { x = x + change(x); return x; }
export function stable(x: int32, y: int32): int32 { return x + y; }
class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function field(x: mut<Box>): int32 { return x.n + change(x.n); }`);
    for (const name of ["run", "field"]) {
        const body = select(name);
        const row = name === "run" ? body.named("store")[0] : body.named("return")[0];
        const { left, right } = body.expression(row.value.value).value;
        assert.equal(api.variantAccess(left.access), "CopyValue");
        assert.ok(left.save);
        assert.notDeepEqual(left.save, left.place.root.value);
        assert.equal(api.bindingAt(body.sample, left.save).name, null);
        assert.equal(body.expression(right).name, "call");
        assert.equal(right.save, null);
    }
    const stable = select("stable");
    const sum = stable.expression(stable.named("return")[0].value.value);
    assert.equal(sum.value.left.save, null);
    assert.equal(sum.value.right.save, null);
});

test("every earlier call operand keeps its own observation across a later change", () => {
    const body = compile(`
function change(x: mut<int32>): int32 { x += 1; return x; }
function three(a: owned<int32>, b: owned<int32>, c: owned<int32>): int32 { return a + b + c; }
export function run(x: mut<int32>): int32 { return three(x, x, change(x)); }`)();
    const call = body.expression(body.named("return")[0].value.value);
    const [a, b, c] = call.value.inputs;
    assert.ok(a.save);
    assert.ok(b.save);
    assert.notDeepEqual(a.save, b.save);
    assert.equal(c.save, null);
});

function checkMeasurement(body, event, base, selector) {
    assert.equal(api.variantCheck(event.check), "BoundCheck");
    const bound = event.check.value;
    assert.equal(api.variantLimit(bound.length), "MeasuredLength");
    const measured = bound.length.value;
    assert.deepEqual(measured.base, base.expression);
    assert.deepEqual(measured.at.node, event.point.node);
    assert.ok(measured.at.phase < event.point.phase);
    assert.equal(api.phaseName(body.event(measured.at).phase), "Invoke");
    assert.deepEqual(measured.binding.owner, base.expression.owner);
    assert.equal(api.variantLimit(bound.index), "Location");
    assert.deepEqual(bound.index.value.path, []);
    assert.deepEqual(bound.index.value.root.value, selector.save);
    assert.notDeepEqual(measured.binding, selector.save);
    assert.deepEqual(selector.observe.node.value, selector.expression);
}

test("an effectful selector supplies one saved index before the measured bound", () => {
    const body = compile(`
function position(i: mut<uint32>): uint32 { i += 1; return i; }
export function run(xs: int32[], i: mut<uint32>): int32 { return xs[position(i)]; }`)();
    const projection = body.named("projection").find(row => row.value.part.value.bounds);
    const part = projection.value.part.value;
    assert.equal(body.expression(part.selector).name, "call");
    assert.equal(body.named("call").length, 1);
    checkMeasurement(body, body.event(part.bounds), projection.value.base, part.selector);
});

test("insertion retains its index through the last argument and measures its receiver once", () => {
    const body = compile(`
function value(i: mut<uint32>): int32 { i += 1; return 4; }
export function run(xs: mut<int32[]>, i: mut<uint32>): void { xs.insert(i, value(i)); }`)();
    const insert = body.named("call").find(row => row.value.inputs.length === 3);
    const [base, index, value] = insert.value.inputs;
    assert.equal(body.expression(value).name, "call");
    const checks = insert.events.filter(event => event.check !== null);
    assert.equal(checks.length, 1);
    checkMeasurement(body, checks[0], base, index);
});

test("an indexed loan retains its selector and the bound belongs to its projection", () => {
    const body = compile(`
function get(n: int32): int32 { return n; }
export function run(xs: int32[], i: uint32): int32 { return get(xs[i]); }`)();
    const input = body.named("call")[0].value.inputs[0];
    const projection = body.expression(input);
    assert.equal(projection.name, "projection");
    const element = projection.value.part.value;
    assert.equal(body.expression(element.selector).name, "read");
    const check = body.event(element.bounds);
    assert.ok(check.check);
    checkMeasurement(body, check, projection.value.base, element.selector);
    assert.ok(api.hasFailure(check));
    assert.equal(projection.events.filter(event => event.check !== null).length, 1);
    assert.ok(input.selectors.length > 0 || input.place?.path.length > 0);
    assert.notDeepEqual(input.observe, input.handoff);
});

test("returning an owned value hands it to the return statement", () => {
    const body = compile("export function run(x: owned<string>): string { return move(x); }")();
    const row = body.named("return")[0];
    const value = row.value.value;
    assert.equal(api.isExpression(value.handoff), false);
    assert.equal(value.handoff.node.value.position, row.position);
    assert.ok(body.event(value.handoff).reachable);
    assert.equal(body.expression(value).name, "read");
});

test("a second selection cannot read the first selection's operand", () => {
    const select = compile("export function run(x: int32): int32 { return x; }");
    const first = select();
    const next = select();
    const use = first.named("return")[0].value.value;
    assert.throws(() => api.observed(next.sample, use), /outside this selected body/);
});

test("a long expression has one occurrence per call and no recursive walk in the test", () => {
    const n = 96;
    const text = "id(".repeat(n) + "x" + ")".repeat(n);
    const body = compile(`
function id(n: int32): int32 { return n; }
export function run(x: int32): int32 { return ${text}; }`)();
    const trace = calls(body, body.expression(body.named("return")[0].value.value));
    assert.equal(trace.length, n);
    assert.equal(trace[0], "id(x)");
    assert.equal(trace.at(-1), text);
});

function destination(body, input, name) {
    const target = input.place;
    assert.ok(target);
    assert.deepEqual(target, body.expression(input).row.place);
    const binding = api.bindingAt(body.sample, target.root.value);
    assert.equal(binding.name, name);
    return binding.storage;
}

test("sum updates total in its own home without taking its address", () => {
    const body = compile(`
export function sum(xs: int32[]): int32 {
    let total = 0;
    for (const x of xs) { if (x > 0) total += x; }
    return total;
}`)("sum");
    const update = body.named("update")[0].value;
    assert.equal(destination(body, update.place, "total").addressRequired, false);
    assert.deepEqual(update.place.place.path, []);
    assert.equal(update.saved, null);
    const traversal = body.named("traversal")[0].value;
    assert.equal(traversal.deliver.sourceUnchanged, true);
    assert.equal(destination(body, traversal.source, "xs").addressRequired, false);
});

test("an owned cursor item moves from the present arm at delivery", () => {
    const body = compile(`
import { operators } from "lang:arithmetic";
class Cursor {
    n: borrow<int32, n>;
    constructor(n: int32) { this.n = n; }
    [operators.next](this: mut<Cursor>): int32 | null { return this.n; }
}
class Values {
    n: int32;
    constructor() { this.n = 3; }
    [operators.iterate](this: Values): origins<Cursor, this> { return new Cursor(this.n); }
}
export function run(values: Values): int32 {
    for (const value of values) return value;
    return 0;
}`)();
    const [traversal] = body.named("traversal");
    assert.equal(api.variantDeliveryAccess(traversal.value.deliver.access), "MoveValue");
    assert.equal(api.phaseName(body.event(traversal.value.deliver.point).phase), "Deliver");
});

test("accumulate preserves the exported mutable input and the address of a replaced local", () => {
    const body = compile(`
type File = { n: int32 };
function replace(n: mut<int32>): void { n = 9; }
export function accumulate(f: mut<File>): int32 {
    let local = 1;
    replace(local);
    f.n += local;
    return f.n;
}`)("accumulate");
    const update = body.named("update")[0].value;
    // An exported mutable parameter keeps its caller's location, even for a field update.
    assert.equal(destination(body, update.place, "f").addressRequired, true);
    assert.equal(update.place.place.path.at(-1).value.index, 0);
    const input = body.named("call")[0].value.inputs[0];
    assert.equal(destination(body, input, "local").addressRequired, true);
});

test("positives keeps the suspended source independently of its address", () => {
    const body = compile(
        `
export function* positives(xs: owned<int32[]>): Sequence<int32> {
    for (const x of xs) { if (x > 0) yield x; }
}`,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )("positives");
    const each = body.named("traversal")[0].value;
    assert.equal(each.deliver.sourceUnchanged, true);
    const storage = destination(body, each.source, "xs");
    assert.equal(storage.suspended, true);
    assert.equal(storage.addressRequired, false);
});

test("indexed writes and mutable arguments keep their own checked selector", () => {
    const body = compile(`
function replace(n: mut<int32>): void { n = 5; }
export function run(xs: mut<int32[]>, i: uint32): void {
    xs[i] += 1;
    xs[i] = 2;
    replace(xs[i]);
}`)();
    const inputs = [
        body.named("update")[0].value.place,
        body.named("store")[0].value.place,
        body.named("call")[0].value.inputs[0],
    ];
    for (const input of inputs) {
        destination(body, input, "xs");
        const element = input.place.path.at(-1).value;
        assert.ok(element.bound !== null);
        assert.deepEqual(input.selectors, [element.index.value]);
    }
    assert.equal(new Set(inputs.map(input => input.selectors[0].position)).size, 3);
});

test("a final declaration leaves its fallible owner end on the enclosing sequence", () => {
    const body = compile(`
        function* pending(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        export function run(n: int32): void {
            if (n === 2) { const items = pending(); }
        }
    `)();
    const [declaration] = body.named("declare");
    const scope = body
        .named("sequence")
        .find(row => row.value.children.some(child => child.position === declaration.position)).value;
    const exit = body.event(scope.fallthrough).outcomes.value.completed.value.transfer;
    assert.deepEqual(exit.crossed, [scope.scope]);
    const cleanup = api.cleanupOf(body.sample, true);
    const entry = cleanup.entries[exit.entry.position];
    assert.deepEqual(entry.scope, scope.scope);
    assert.ok(entry.onFailure);
    const end = cleanup.regions[scope.scope.position].form.value.ends[entry.start.value.index];
    assert.deepEqual(end.work.value.value.root.value, declaration.value.binding);
    assert.ok(end.fails);
    for (const phase of declaration.events) {
        assert.notDeepEqual(phase.outcomes?.value.completed?.value.transfer.entry, exit.entry);
    }
});

test("a compound update carries its old numeric value through right-side suspension", () => {
    const body = compile(
        `
        async function change(): Task<int32> { return 2; }
        export async function run(): Task<int32> {
            let x = 3;
            x += await change();
            return x;
        }`,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )();
    const update = body.named("update")[0].value;
    const wait = body.expression(update.right);
    assert.equal(wait.name, "wait");
    assert.ok(body.event(update.old).reachable);
    assert.ok(update.saved);
    assert.notDeepEqual(update.saved, update.place.place.root.value);
    assert.equal(api.bindingAt(body.sample, update.saved).name, null);
    assert.ok(wait.value.waiting.cancellable);
    assert.ok(wait.value.waiting.cases.length > 0);
    for (const path of wait.value.waiting.cases) {
        assert.ok(path.live.some(value => value.position === update.saved.position));
    }
    assert.deepEqual(update.right.handoff, update.compute);
});

function completedCleanup(body, point) {
    const path = body.event(point).outcomes.value.completed.value.transfer;
    const entry = api.cleanupOf(body.sample, true).entries[path.entry.position];
    assert.ok(path.crossed.some(scope => scope.position === entry.scope.position));
    assert.ok(entry.start.value.index !== undefined || entry.start.value.plan !== undefined);
    return entry.scope;
}

test("leaving a traversal ends the source and completing a nested body ends the current item", () => {
    const body = compile(`
        class Item {
            n: int32;
            constructor() { this.n = 1; }
            @drop release(this: mut<Item>): void {}
        }
        function* produce(): Sequence<Item> { yield new Item(); }
        export function run(): int32 {
            let total = 0;
            for (const item of produce()) {
                if (item.n === 2) { break; }
                total += item.n;
            }
            return total;
        }
    `)();
    const row = body.named("traversal")[0].value;
    const source = completedCleanup(body, row.onBreak);
    const item = completedCleanup(body, row.onContinue);
    assert.notDeepEqual(source, item);
});

test("the completion of a for loop leaves the scope of its acquired initializer", () => {
    const body = compile(`
        class Item {
            n: int32;
            constructor() { this.n = 1; }
            @drop release(this: mut<Item>): void {}
        }
        export function run(limit: int32): int32 {
            let result = 0;
            for (let box = new Item(); result < limit; box.n = 9) {
                result += box.n;
            }
            return result;
        }
    `)();
    completedCleanup(body, body.named("loop")[0].value.onBreak);
});

test("three failing calls and normal completion share the acquired end with four residuals", () => {
    const body = compile(`
        function* pending(): Sequence<int32> {
            try { yield 1; } finally { throw new Error("close"); }
        }
        class File {
            open: boolean;
            items: Sequence<int32>;
            constructor() { this.open = true; this.items = pending(); }
        }
        function open(path: string): File {
            if (path === "") throw new Error("open");
            return new File();
        }
        function check(file: File): void {
            if (!file.open) throw new Error("check");
        }
        export function run(path: string): void {
            const file = open(path);
            check(file);
            check(file);
            check(file);
        }
    `)();
    const file = body.named("declare")[0].value;
    for (const keep of [false, true]) {
        const cleanup = api.cleanupOf(body.sample, keep);
        const block = body.named("sequence")[0].value.scope;
        const ends = cleanup.regions[block.position].form.value.ends;
        assert.equal(ends.length, 1);
        assert.ok(ends[0].fails);
        assert.equal(api.variantAcquisition(ends[0].activeFrom), "Point");
        assert.deepEqual(ends[0].activeFrom.value, file.complete);
        assert.deepEqual(ends[0].work.value.value.root.value, file.binding);
        const active = cleanup.entries.filter(e => e.scope?.position === block.position && e.start.value.index === 0);
        assert.equal(active.length, 4);
        assert.equal(new Set(active.map(e => e.onFailure.entry.position)).size, 4);
        const open = body.expression(file.initial).value;
        const failure = body.event(open.invoke).outcomes.value.failed.value.transfer;
        assert.ok(!active.some(e => e.key.position === failure.entry.position));
    }
});

test("a lexical capture of an integer needs no visible end", () => {
    const body = compile(`
        export function run(): int32 {
            let total = 0;
            let add = (n: int32): void => { total += n; };
            add(7);
            return total;
        }
    `)();
    const cleanup = api.cleanupOf(body.sample, false);
    for (const plan of cleanup.generals) {
        for (const step of plan.steps) {
            const install = step.value.work.value.entry;
            assert.ok(cleanup.entries[install.position].install);
        }
    }
    assert.ok(cleanup.regions.every(region => region === null || region.form.value.ends.length === 0));
});

test("a nonfailure exit marks only the finalizers it leaves while they are running", () => {
    const select = compile(`
        export function pending(): int32 { try { return 1; } finally {} }
        export function overrides(on: boolean): int32 {
            try { return 1; } finally { if (on) return 2; }
        }
        export function nested(): int32 {
            try { return 1; } finally { try {} finally { return 2; } }
        }
        export function local(n: int32): void {
            try {} finally { while (n > 0) { break; } }
        }
        export function outerBreak(n: int32): void {
            while (n > 0) { try {} finally { break; } }
        }
        export function outerContinue(n: int32): void {
            let i = n;
            while (i > 0) { i -= 1; try {} finally { continue; } }
        }
        export function innerBreak(n: int32): void {
            try {} finally { while (n > 0) { try {} finally { break; } } }
        }
        export function excluded(): void { try {} finally { if (false) return; } }
        export function fails(): void { try {} finally { throw new Error("end"); } }
        export function rescued(): void { try { throw new Error("body"); } catch { return; } }
    `);
    const marks = name =>
        select(name)
            .named("protected")
            .map(row => row.value.leavesFinalizer);
    for (const name of ["pending", "local", "excluded", "fails", "rescued"]) {
        assert.deepEqual(marks(name), [false], name);
    }
    for (const name of ["overrides", "outerBreak", "outerContinue"]) {
        assert.deepEqual(marks(name), [true], name);
    }
    assert.deepEqual(marks("nested"), [true, true]);
    assert.deepEqual(marks("innerBreak"), [false, true]);
});

test("an unchanged present payload names the acquisition on the coalescence", () => {
    const body = compile(`
        class Mark { constructor() {} @drop end(this: mut<Mark>): void {} }
        function maybe(some: boolean): Mark | null { return some ? new Mark() : null; }
        export function run(some: boolean): Mark {
            const got: Mark = maybe(some) ?? new Mark();
            return move(got);
        }
    `)();
    const rows = body.expressions.filter(row => api.variantExpression(row.row.kind) === "Coalesce");
    assert.equal(rows.length, 1);
    const { position, value } = rows[0];
    decision(body, value.left);
    assert.ok(value.acquire);
    assert.equal(value.acquire.node.value.position, position);
    assert.equal(api.phaseName(body.event(value.acquire).phase), "Acquire");
    assert.notDeepEqual(value.acquire, value.fallback.take);
});

test("the result of a nested coalescence is saved separately from the payload it takes", () => {
    const body = compile(`
        class Mark {
            n: int32;
            constructor(n: int32) { this.n = n; }
            @drop end(this: mut<Mark>): void { this.n = 0; }
        }
        function maybe(on: boolean): Mark | null { return on ? new Mark(3) : null; }
        export function run(on: boolean): int32 {
            const got: Mark = maybe(on) ?? maybe(!on) ?? new Mark(6);
            return got.n;
        }
    `)();
    const joins = body.expressions.filter(row => api.variantExpression(row.row.kind) === "Coalesce");
    assert.equal(joins.length, 2);
    const outer = joins.find(row => joins.includes(body.expression(row.value.left)));
    const use = outer.value.left;
    const inner = body.expression(use).value;
    assert.ok(inner.acquire);
    assert.ok(outer.value.acquire);
    assert.ok(use.save);
    assert.ok(inner.left.save);
    assert.notDeepEqual(use.save, inner.left.save);
    for (const keep of [false, true]) {
        const cleanup = api.cleanupOf(body.sample, keep);
        const ends = [
            ...cleanup.regions.flatMap(region => region?.form.value.ends ?? []),
            ...cleanup.generals
                .flatMap(plan => plan.steps)
                .filter(step => api.variantStep(step) === "Action")
                .map(step => step.value),
        ].filter(end => api.variantWork(end.work) === "EndValue");
        assert.ok(ends.some(end => end.work.value.value.root.value.position === use.save.position));
    }
});

test("a traversal retains the acquired sequence while both offers transfer only their items", () => {
    const body = compile(`
        function* items(): Sequence<int32> { yield 2; }
        export function* run(): Sequence<int32> { yield 1; yield* items(); }
    `)();
    const offers = body.statements.filter(row => api.variantStatement(row.row.kind) === "Offer");
    const loop = body.statements.find(row => api.variantStatement(row.row.kind) === "Traversal").value;
    assert.ok(loop.source.save);
    assert.equal(api.bindingAt(body.sample, loop.source.save).name, null);
    assert.equal(offers.length, 2);
    for (const { value: offer } of offers) {
        assert.deepEqual(offer.value.handoff, offer.transfer);
        assert.equal(api.phaseName(body.event(offer.transfer).phase), "Acquire");
        assert.equal(offer.value.save, null);
    }
});

test("a computed test subject delivers its read loan at the producer observation", () => {
    const body = compile(`
        class Box<T> {}
        function make(): Box<int32> { return new Box<int32>(); }
        export function run(): boolean {
            if (is<Box<int32 | string>>(make())) return false;
            else return true;
        }
    `)();
    const test = body.expressions.find(row => api.variantExpression(row.row.kind) === "TypeTest");
    const subject = test.value.value;
    const call = body.expression(subject);
    assert.equal(call.name, "call");
    assert.ok(call.value.invoke.phase < subject.observe.phase);
    const delivered = body.event(subject.observe);
    assert.equal(api.phaseName(delivered.phase), "Observe");
    const at = delivered.outcomes.value.completed.value.transfer.entry;
    const cleanup = api.cleanupOf(body.sample, true);
    assert.notEqual(api.variantStart(cleanup.entries[at.position].start), "NoWork");
});

test("a nonreturning right operand keeps the original simple, indexed and compound destinations", () => {
    const select = compile(`
        class Cell {
            value: int32;
            constructor(value: int32) { this.value = value; }
            static [operators.add](a: Cell, b: uint8): never { throw new Error("stop"); }
        }
        function stop(): never { throw new Error("stop"); }
        function which(): uint32 { return 0; }
        export function plain(): void { let x: int32 = 0; x = stop(); }
        export function indexed(): void { let items: int32[] = [1]; items[which()] = stop(); }
        export function compound(): int32 {
            let cell = new Cell(9);
            try { cell += 1; } catch (error) { return cell.value; }
            return 0;
        }
    `);
    for (const [fn, name] of [
        ["plain", "x"],
        ["indexed", "items"],
        ["compound", "cell"],
    ]) {
        const body = select(fn);
        const store = body.named("store")[0].value;
        const destination = store.place;
        assert.ok(destination.place);
        assert.equal(api.bindingAt(body.sample, destination.place.root.value).name, name);
        assert.deepEqual(body.expression(destination).row.place, destination.place);
        if (fn === "indexed") {
            assert.equal(destination.selectors.length, 1);
            assert.equal(body.named("call").length, 2);
        }
        if (fn === "compound") {
            assert.ok(store.previous);
        }
    }
});

test("a view that moves its source takes its base at the transfer", () => {
    const body = compile(`
        export function run(): void {
            if (true ?? null ?? true) return;
        }
    `)();
    const cast = body.expressions.find(row => api.variantExpression(row.row.kind) === "Cast");
    assert.ok(cast);
    const take = cast.value.value.handoff;
    assert.equal(take.node.value.position, cast.position);
    assert.equal(api.phaseName(body.event(take).phase), "Acquire");
});

test("a joined loan survives the wait for a later argument in its own slot", () => {
    const body = compile(
        `
        class C { n: int32; constructor() { this.n = 6; } }
        async function w(): Task<int32> { return 1; }
        function two(a: C, b: int32): int32 { return a.n + b; }
        export async function run(b: boolean): Task<int32> {
            return two(b ? new C() : new C(), await w());
        }`,
        (client, project) => {
            addExecutor(client, project);
            addFrame(client, project);
        },
    )();
    const call = body.named("call").find(row => row.value.inputs.length === 2);
    const [input, later] = call.value.inputs;
    assert.equal(body.expression(later).name, "wait");
    assert.equal(input.wholeBacking, null);
    assert.equal(input.support.length, 2);
    assert.ok(input.save);
    for (const source of input.support) {
        assert.notDeepEqual(input.save, source.backing.root.value);
    }
});

test("an uninhabited traversal item has no private completion to publish", () => {
    const body = compile(`
        export function run(): int32 {
            const values: never[] = [];
            for (const value of values) return value;
            return 3;
        }
    `)();
    const [loop] = body.named("traversal");
    assert.ok(loop.value.item);
});

test("omitted record parts keep their positions without reading unused fields", () => {
    const select = compile(`
        type Triple = { a: int32, b: int32, c: int32 };
        export function run(it: owned<Triple>): int32 {
            const { b } = move(it);
            return b;
        }
        export function named(it: owned<Triple>): int32 {
            const { a, b } = move(it);
            return b;
        }
    `);
    for (const name of ["run", "named"]) {
        const body = select(name);
        const [pattern] = body.named("destructure");
        const parts = pattern.value.parts;
        assert.deepEqual(
            parts.map(part => part.field),
            [0, 1, 2],
        );
        assert.deepEqual(
            parts.map(part => (part.binding === null ? null : api.bindingAt(body.sample, part.binding).name)),
            [name === "named" ? "a" : null, "b", null],
        );
        assert.equal(parts[0].binding === null, name === "run");
        assert.equal(parts[2].binding, null);
        for (const part of parts) {
            assert.equal(api.phaseName(body.event(part.acquire).phase), "Acquire");
        }
    }
});

test("an omitted field with its own end keeps the exact unnamed binding", () => {
    const body = compile(`
        class C {
            n: int32;
            constructor() { this.n = 1; }
            @drop end(this: mut<C>): void { this.n = 0; }
        }
        type Triple = { a: C, b: int32, c: int32 };
        export function run(it: owned<Triple>): int32 {
            const { b } = move(it);
            return b;
        }
    `)();
    const [pattern] = body.named("destructure");
    const [first, named, last] = pattern.value.parts;
    assert.ok(first.binding);
    assert.equal(api.bindingAt(body.sample, first.binding).name, null);
    assert.equal(api.bindingAt(body.sample, named.binding).name, "b");
    assert.equal(last.binding, null);
    for (const keep of [false, true]) {
        const cleanup = api.cleanupOf(body.sample, keep);
        const ends = cleanup.regions.flatMap(region => region?.form.value.ends ?? []);
        const fields = ends.filter(end => api.variantWork(end.work) === "EndValue");
        assert.ok(fields.some(end => end.work.value.value.root.value.position === first.binding.position));
    }
});
