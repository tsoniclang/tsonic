import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";
import { caseFrame, withCaseDriver } from "../entry/executor.mjs";
import { compareBrokerExits } from "./broker.mjs";
import { account, compareAccount } from "./account.mjs";
import { nested } from "./damage.mjs";
import { bodyText } from "./text.mjs";

export const clientRoots = [
    "src/index.ts",
    "test/program/bodies/read.tsonic.ts",
    "test/program/bodies/phase.tsonic.ts",
    "test/program/bodies/traversal.tsonic.ts",
    "test/program/bodies/variants.tsonic.ts",
];

export async function compileBodyClient() {
    const api = await compileClient("test/program/bodies/coverage.tsonic.ts", { roots: clientRoots });
    // Use the same executor, launch and frame registrations as native case clients.
    // cases/current.build guards exact-budget projects before adding driver sources.
    return { source: api, selection: withCaseDriver(api, caseFrame) };
}

function checked(api, content) {
    const project = projectOf({ ...content, ambient: { app: ["lang:all"] } });
    const result = api.checkSource(build(api, project));
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly);
    return result.assembly;
}

function selection(api, content, entry) {
    return api.textSelection(checked(api, content), entry);
}

export function accountReadings(api) {
    assert.equal(account.trimEnd().split("\n").length, 44);
    const assembly = checked(api, { library: false, source: account });
    const selected = api.textSelection(assembly, null);
    const texts = new Map();
    for (const name of ["sum", "longest"]) {
        const body = api.textBody(selected, name, null);
        const answer = api.delivery(body);
        assert.equal(answer.protocol, "elements", name);
        assert.equal(answer.unchanged, true, name);
        assert.equal(answer.access, "lend", name);
        compareAccount(api, assembly, selected, body.id.value, name);
        texts.set(name, bodyText(api, body));
    }
    return texts;
}

export function nestedReading(api) {
    const selected = selection(api, { library: true, boundary: true, source: nested }, "run");
    return bodyText(api, api.textBody(selected, "run", null));
}

export function entryReachability(api) {
    function load(code) {
        const source = `
            function stop(): never { while (true) {} }
            function use(a: int32, b: int32): int32 { return a + b; }
            export function run(n: int32): int32 { ${code} }
        `;
        const body = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        function inspect(row, reachable) {
            assert.equal(row.reachable, reachable, code);
            if (!reachable) {
                assert.ok(
                    row.events.every(event => !event.reachable),
                    code,
                );
            }
            return row.kind.value;
        }
        const statement = (id, reachable) => inspect(api.textStatement(body, id), reachable);
        const expression = (use, reachable) => inspect(api.textExpression(body, use.expression), reachable);
        const children = statement(body.root, true).children;
        return { children, statement, expression };
    }
    {
        const { children, statement, expression } = load("if (false) { return n + 1; } return 2;");
        const branch = statement(children[0], true);
        expression(branch.test, true);
        const block = statement(branch.yes, false);
        const sum = expression(statement(block.children[0], false).value, false);
        expression(sum.left, false);
        expression(sum.right, false);
        expression(statement(children[1], true).value, true);
    }
    {
        const { children, statement } = load("try { return n; } catch (e) { return 2; }");
        const guarded = statement(children[0], true);
        statement(guarded.body, true);
        const handler = statement(guarded.handler.body, false);
        statement(handler.children[0], false);
    }
    for (const condition of [false, true]) {
        const { children, statement, expression } = load("return " + condition + " ? 2 : 3;");
        const choice = expression(statement(children[0], true).value, true);
        expression(choice.test, true);
        expression(choice.yes, condition);
        expression(choice.no, !condition);
    }
    for (const test of ["true || false", "false && true", "false || true", "true && false"]) {
        const { children, statement, expression } = load("const ok = " + test + "; return ok ? 1 : 2;");
        const choice = expression(statement(children[0], true).initial, true);
        expression(choice.left, true);
        expression(choice.right, test === "true && false" || test === "false || true");
    }
    {
        const { children, statement, expression } = load("return use(n, stop());");
        const prefix = expression(statement(children[0], true).value, true);
        expression(prefix.effects[0], true);
        expression(prefix.result, true);
    }
    {
        const { children, statement, expression } = load("if (true) { return 1; } let j: int32; j = n; return j;");
        statement(children[1], false);
        const store = statement(children[2], false);
        expression(store.place, false);
        expression(store.value, false);
        statement(children[3], false);
    }
}

export async function presentConversions(api) {
    function operand(body, use, expected) {
        const row = api.textExpression(body, use.expression);
        assert.equal(api.variantExpression(row.kind), expected);
        return row;
    }
    for (const n of [6, 7]) {
        const file = new URL("../../cases/corpus/interfaces/choices/choice-parameter-" + n + ".ts", import.meta.url);
        const source = await readFile(file, "utf8");
        const selected = selection(api, { library: true, source }, "f");
        const body = api.textBody(selected, "f", null);
        const read = (use, expected) => operand(body, use, expected).kind.value;
        const block = api.textStatement(body, body.root).kind.value;
        const returned = api.textStatement(body, block.children[0]).kind.value;
        const call = read(returned.value, "Call");
        const choice = read(call.inputs[0], "Conditional");
        const test = read(choice.test, "TypeTest");
        const yes = read(choice.yes, "Cast");
        const no = read(choice.no, "Cast");
        assert.ok(yes.delivery !== null && no.delivery !== null);
        const projection = read(yes.value, "Projection");
        const saved = read(projection.base, "Read");
        assert.equal(saved.root.value.position, test.value.save.position);
        read(test.value, n === 6 ? "Call" : "Conditional");
    }
    for (const [result, fallback, widens] of [
        ["A", "new A()", false],
        ["A | null", "null", false],
        ["A | B | null", "new B()", true],
        ["A | B", "new B()", true],
    ]) {
        const source = `
            class A { x: int32; constructor() { this.x = 5; } }
            class B { y: int32; constructor() { this.y = 7; } }
            function first(on: boolean): A | null { return on ? new A() : null; }
            function second(): ${result} { return ${fallback}; }
            export function choose(on: boolean): ${result} {
                const value = first(on) ?? second();
                return move(value);
            }
        `;
        const selected = selection(api, { library: true, source }, "choose");
        const body = api.textBody(selected, "choose", null);
        const block = api.textStatement(body, body.root).kind.value;
        const local = api.textStatement(body, block.children[0]).kind.value;
        const read = (use, expected) => operand(body, use, expected);
        if (!widens) {
            const plain = read(local.initial, "Coalesce");
            const left = read(plain.kind.value.left, "Call");
            const fallback = read(plain.kind.value.fallback, "Call");
            assert.equal(left.type.position === plain.type.position, result === "A | null");
            assert.equal(fallback.type.position, plain.type.position);
            continue;
        }
        const join = read(local.initial, "Conditional");
        const choice = join.kind.value;
        const test = read(choice.test, "TypeTest").kind.value;
        const left = read(test.value, "Call");
        const cast = read(choice.yes, "Cast");
        const projection = read(cast.kind.value.value, "Projection").kind.value;
        assert.equal(api.variantPart(projection.part), "ArmValue");
        const saved = read(projection.base, "Read").kind.value;
        assert.deepEqual(saved.root.value, test.value.save);
        const right = read(choice.no, "Call");
        assert.notEqual(left.type.position, join.type.position);
        assert.equal(cast.type.position, join.type.position);
        assert.equal(right.type.position, join.type.position);
        assert.equal(api.textBinding(body, local.binding.position).type.position, join.type.position);
    }
}

export function switchSubjects(api) {
    for (const [input, subject, direct] of [
        ["n: int32", "n", true],
        ["n: mut<int32>", "n", true],
        ["p: Pair", "p.n", false],
    ]) {
        const source = `
            class Pair { n: int32; constructor(value: int32) { this.n = value; } }
            export function run(${input}): int32 {
                switch (${subject}) { case 1: return 4; case 2: return 3; default: return 2; }
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const block = api.textStatement(body, body.root).kind.value;
        const choice = api.textStatement(body, block.children[0]).kind.value;
        assert.equal(choice.subject.save === null, direct, input);
        const expected = direct ? choice.subject.place.root.value : choice.subject.save;
        for (const arm of choice.arms.slice(0, 2)) {
            const compare = api.textExpression(body, arm.keys[0].expression).kind.value;
            const read = api.textExpression(body, compare.left.expression).kind.value;
            assert.equal(read.root.value.position, expected.position, input);
            assert.equal(compare.left.place.root.value.position, expected.position, input);
            if (direct) {
                assert.deepEqual(compare.left.place.path, choice.subject.place.path, input);
            }
        }
    }
}

export function callablePairs(api) {
    const source = `
        function use(f: () => int32): int32 { return f(); }
        function flag(f: () => boolean): boolean { return f(); }
        export function run(f: (() => int32) & Send): int32 { return use(f) + use(f); }
        export function other(f: (() => boolean) & Send): boolean { return flag(f); }
        export function ordinary(f: () => int32): int32 { return use(f); }
    `;
    for (const [root, target] of [
        ["run", "use"],
        ["other", "flag"],
        ["ordinary", "use"],
    ]) {
        const selected = selection(api, { library: true, source }, root);
        function parameter(name) {
            const body = api.textBody(selected, name, null);
            return api.textBinding(body, body.signature.parameters[0].position).type.position;
        }
        const expected = root === "ordinary" ? [] : [parameter(root), parameter(target)];
        assert.deepEqual(api.callablePairs(selected), expected, root);
    }
}

export function closureUses(api) {
    const fn = "const f = (n: int32): int32 => n + 1;";
    const bump = "let n: int32 = 0; let bump = (): void => { n += 1; }; bump(); bump(); return n;";
    for (const [code, names] of [
        [bump, ["bump"]],
        [fn + "return f(f(1));", ["f"]],
        [fn + "return 1;", []],
        [fn + "return f(1) + use(f);", []],
        [fn + "const alias = move(f); return alias(1);", []],
        [fn + "const g = (): int32 => f(1); return g();", ["g"]],
    ]) {
        const source = `
            function use(action: (n: int32) => int32): int32 { return action(1); }
            export function run(): int32 { ${code} }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const direct = body.bindings.filter(binding => binding.storage.directCallOnly);
        assert.deepEqual(
            direct.map(binding => binding.name),
            names,
            code,
        );
    }
}

// A second supplier of the same type is reached only from outer.
// Its executor must not leak into a concrete synchronous call in run.
export function closureExecutors(api) {
    const actual = [];
    const expected = [];
    for (const mode of ["alone", "outer", "wait"]) {
        const wait = mode === "wait";
        const outer = mode === "outer";
        for (const mixed of [false, true]) {
            const source = `
                import { later } from "./turn";
                import { attr, native } from "lang:attributes";
                attr(native({ fails: false, reenters: false, executor: "caller", thread: "program", requires: "nothing" }));
                declare function tick(): int32;
                function use(f: () => int32): int32 { return f(); }
                export ${wait ? "async " : ""}function run(n: owned<int32>): ${wait ? "Task<int32>" : "int32"} {
                    const g = move((): int32 => n);
                    ${wait ? "await later();" : ""}
                    return g() + ${mixed ? "use(g)" : "1"};
                }
                ${outer ? "export function outer(): int32 { const h = (): int32 => tick(); return use(h) + run(42); }" : ""}
            `;
            const selected = selection(api, { library: true, source, turn: true }, outer ? "outer" : "run");
            const body = api.textBody(selected, "run", null);
            const expression = use => api.textExpression(body, use.expression).kind.value;
            const children = api.textStatement(body, body.root).kind.value.children;
            const returned = api.textStatement(body, children.at(-1)).kind.value;
            const call = expression(expression(returned.value).left);
            const binding = api.textBinding(body, expression(call.callee).root.value.position);
            assert.equal(binding.name, "g");
            assert.equal(binding.storage.directCallOnly, !mixed);
            assert.equal(binding.storage.suspended, wait);
            assert.equal(api.variantTarget(call.target.target), "Callable");
            assert.notEqual(call.target.target.value.known, null);
            const caller = body.signature.implicit.some(input => api.variantPurpose(input.purpose) === "Executor");
            const invoke = call.target.requiresExecutor;
            actual.push({ mode, mixed, caller, invoke });
            const uniform = mixed && (outer || wait);
            expected.push({ mode, mixed, caller: wait || uniform, invoke: uniform });
        }
    }
    assert.deepEqual(actual, expected);
}

export function inputReplacement(api) {
    const source = `
        class Pair {
            left: int32;
            constructor(value: int32) { this.left = value; }
        }
        function change(value: mut<int32>): void { value = 7; }
        function forward(value: mut<int32>): void { change(value); }
        export function run(first: mut<int32>, second: mut<Pair>, third: mut<int32>): void {
            forward(first);
            forward(second.left);
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    for (const name of ["change", "forward", "run"]) {
        const body = api.textBody(selected, name, null);
        const replaces = body.signature.parameters.map(id => api.textBinding(body, id.position).storage.replacesInput);
        assert.deepEqual(replaces, name === "run" ? [true, false, false] : [true], name);
    }
}

export function captureWrites(api) {
    for (const mutate of [false, true]) {
        const source = `
            export function run(): int32 {
                let n: int32 = 1;
                let f = move((): int32 => { ${mutate ? "n += 1;" : ""} return n; });
                n = 10;
                return f() * 100 + f() * 10 + n;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        assert.deepEqual(api.captureMutability(selected), [mutate]);
    }
}

export function narrowedAddress(api) {
    const source = `
        class Box {
            n: int32 | null;
            constructor(n: int32) { this.n = n; }
        }
        function next(n: mut<int32>): int32 { n += 1; return n; }
        function forward(value: mut<int32 | null>): void { if (value !== null) { next(value); } }
        export function run(): int32 {
            let x: int32 | null = 7;
            let y: int32 | null = 8;
            let box = new Box(9);
            forward(y);
            if (box.n !== null) { next(box.n); }
            if (x !== null) { next((x)); return x; }
            return 0;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    for (const [name, expected] of Object.entries({ x: true, y: true, box: false })) {
        assert.equal(body.bindings.find(item => item.name === name).storage.addressRequired, expected, name);
    }
    const target = api.textBody(selected, "forward", null);
    assert.equal(api.textBinding(target, target.signature.parameters[0].position).storage.replacesInput, true);
}

export function mutableAddresses(api) {
    const source = `
        class Box {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        function edit(value: mut<Box>): void { value.n += 1; }
        function replace(value: mut<Box>): void { value = new Box(10); }
        function forward(x: mut<Box>, y: mut<Box>): void { edit(x); replace(y); }
        export function run(): int32 {
            let direct = new Box(1);
            let changed = new Box(2);
            let replaced = new Box(3);
            let whole = new Box(4);
            edit(direct);
            forward(changed, replaced);
            replace(whole);
            return direct.n + changed.n + replaced.n + whole.n;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    for (const [name, address] of Object.entries({ direct: false, changed: false, replaced: true, whole: true })) {
        const binding = body.bindings.find(item => item.name === name);
        assert.equal(binding.storage.addressRequired, address, name);
    }
    const forwarded = api.textBody(selected, "forward", null);
    const inputs = forwarded.signature.parameters.map(id => api.textBinding(forwarded, id.position).storage);
    assert.deepEqual(
        inputs.map(item => item.replacesInput),
        [false, true],
    );
    assert.deepEqual(
        inputs.map(item => item.addressRequired),
        [false, true],
    );
}

export function indirectAddresses(api) {
    const signature = "(x: mut<int32 | null>) => void";
    function binding(selected, name, local) {
        const body = api.textBody(selected, name, null);
        return body.bindings.find(item => item.name === local).storage;
    }
    const open = `
        class Box { n: int32 | null; constructor() { this.n = 1; } }
        function change(x: mut<int32 | null>): void {}
        export function run(fn: ${signature}, x: mut<int32 | null>): int32 {
            let a: int32 | null = 8;
            let b: int32 | null = 7;
            let box = new Box();
            fn(a);
            fn(x);
            fn(box.n);
            change(b);
            return 1;
        }
    `;
    const selected = selection(api, { library: true, source: open }, "run");
    assert.equal(binding(selected, "run", "a").addressRequired, true);
    assert.equal(binding(selected, "run", "x").addressRequired, true);
    assert.equal(binding(selected, "run", "x").replacesInput, true);
    assert.equal(binding(selected, "run", "box").addressRequired, false);
    assert.equal(binding(selected, "run", "b").addressRequired, false);
    assert.equal(binding(selected, "change", "x").replacesInput, false);

    const forward = `function call(fn: ${signature}, y: mut<int32 | null>): void { fn(y); }`;
    const body = "let a: int32 | null = 8; call(g, a); return 1;";
    for (const [supplier, write] of [
        ["open", true],
        ["closed", false],
        ["closed", true],
    ]) {
        const external = supplier === "open";
        const type = `(${signature}) & Send`;
        const source = `
            ${forward}
            function change(x: mut<int32 | null>): void { ${write ? "x = 9;" : ""} }
            export function run(${external ? "g: " + type : ""}): int32 {
                ${external ? "" : "const g: " + type + " = change;"}
                ${body}
            }
        `;
        const root = selection(api, { library: true, source }, "run");
        assert.equal(binding(root, "run", "a").addressRequired, write, source);
        assert.equal(binding(root, "call", "y").addressRequired, write, source);
        assert.equal(binding(root, "call", "y").replacesInput, write, source);
    }
}

export function retainedAddresses(api) {
    for (const replace of [false, true]) {
        const source = `
            class Log { n: int32; constructor() { this.n = 0; } }
            class Mark {
                log: mut<Log, log>;
                constructor(log: mut<Log>) { this.log = log; }
                @drop end(this: mut<Mark>): void {
                    ${replace ? "this.log = new Log();" : "this.log.n = this.log.n * 10 + 1;"}
                }
            }
            function work(log: mut<Log>, q: boolean): void {
                const a = new Mark(log);
                if (q) { throw new Error("x"); }
            }
            export function f(q: boolean): int32 {
                let log = new Log();
                try { work(log, q); log.n = log.n * 10 + 2; }
                catch { log.n = log.n * 10 + 3; }
                finally { log.n = log.n * 10 + 4; }
                return log.n;
            }
        `;
        const selected = selection(api, { library: true, source }, "f");
        const work = api.textBody(selected, "work", null);
        const first = api.textStatement(work, work.root).kind.value.children[0];
        const initial = api.textStatement(work, first).kind.value.initial;
        const call = api.textExpression(work, initial.expression).kind.value;
        const constructor = api.textInstance(selected, call.target.target.value);
        assert.equal(constructor.definition.name, "constructor");
        for (const body of [api.textBody(selected, "f", null), work, constructor]) {
            const binding = body.bindings.find(item => item.name === "log");
            assert.equal(binding.storage.addressRequired, replace, body.definition.name);
            assert.equal(binding.storage.replacesInput, body.definition.name !== "f" && replace, body.definition.name);
        }
        const drop = api.textMethod(selected, "end", null);
        const receiver = api.textBinding(drop, drop.signature.receiver.position).storage;
        assert.equal(receiver.addressRequired, false);
        assert.equal(receiver.replacesInput, false);
    }
}

export function returnedAddresses(api) {
    for (const replace of [false, true]) {
        const source = `
            class Log { n: int32; constructor() { this.n = 0; } }
            function lend(log: mut<Log>): mut<Log, log> { return log; }
            export function run(): int32 {
                let local = new Log();
                let saved: mut<Log> = lend(local);
                ${replace ? "saved = new Log();" : "saved.n += 1;"}
                return saved.n;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const lend = api.textBody(selected, "lend", null);
        const input = api.textBinding(lend, lend.signature.parameters[0].position).storage;
        assert.equal(input.escapes, true);
        assert.equal(input.addressRequired, replace);
        assert.equal(input.replacesInput, replace);
        const body = api.textBody(selected, "run", null);
        for (const name of ["local", "saved"]) {
            const binding = body.bindings.find(item => item.name === name);
            assert.equal(binding.storage.addressRequired, replace, name);
        }
    }
}

export function capturedAddress(api) {
    for (const passed of [false, true]) {
        const source = `
            function addOne(n: mut<int32>): void { n += 1; }
            export function run(): int32 {
                let total: int32 = 0;
                let add = (): void => { ${passed ? "addOne(total);" : "total += 1;"} };
                add();
                return total;
            }
        `;
        const selected = selection(api, { library: true, source }, "run");
        const body = api.textBody(selected, "run", null);
        const total = body.bindings.find(binding => binding.name === "total");
        assert.equal(total.storage.captured, true);
        assert.equal(total.storage.addressRequired, passed);
    }
}

function syntheticFlags(plan, lexical, count) {
    const regions = plan.regions.filter(region => region !== null && region.initial.length > 0);
    assert.equal(regions.length, 1);
    const region = regions[0];
    assert.ok(!lexical.includes(region.scope.position));
    assert.equal(region.initial.length, count);
    for (const { guard, value } of region.initial) {
        assert.deepEqual(guard.scope, region.scope);
        assert.equal(value, false);
        const same = bit => bit.scope.position === guard.scope.position && bit.position === guard.position;
        assert.ok(
            plan.entries.some(entry => entry.sample.some(same)),
            "guard sampled before cleanup",
        );
        const updates = plan.entries.flatMap(entry => entry.changes).filter(change => same(change.guard));
        assert.ok(
            updates.some(update => update.value),
            "guard set when the duty becomes live",
        );
    }
}

export function syntheticActivation(api) {
    const suspended = `
        import { later } from "./turn";
        class C { n: int32; constructor() { this.n = 6; } }
        async function w(): Task<int32> { await later(); return 1; }
        function two(a: C, b: int32): int32 { return a.n + b; }
        async function f(b: boolean): Task<int32> { return two(b ? new C() : new C(), await w()); }
        export async function run(): Task<int32> {
            const a = await f(true);
            const b = await f(false);
            return a + b;
        }
    `;
    const task = selection(api, { library: true, source: suspended, turn: true }, "run");
    const f = api.textBody(task, "f", null);
    const root = api.textStatement(f, f.root).kind.value;
    const none = api.textCleanup(f);
    const all = api.textFullCleanup(f);
    assert.ok(none.regions.every(region => region === null));
    assert.ok(none.entries.every(entry => entry.changes.length === 0 && entry.sample.length === 0));
    syntheticFlags(all, [root.scope.position], 2);

    const generator = `
        function* steps(): Sequence<int32> {
            try { yield 1; yield 2; } finally { throw new Error("close"); }
        }
        function bad(): void { for (const x of steps()) { break; } }
        function f(): void { try { bad(); } finally { throw new Error("again"); } }
        export function run(n: int32): int32 {
            let k: int32 = n;
            try { try { f(); } finally { k += 10; } }
            catch (e) { return e.message === "again" ? k + 1 : k + 2; }
            return k;
        }
    `;
    const selected = selection(api, { library: true, source: generator }, "run");
    const bad = api.textBody(selected, "bad", null);
    const outer = api.textStatement(bad, bad.root).kind.value;
    const loop = api.textStatement(bad, outer.children[0]).kind.value;
    const inner = api.textStatement(bad, loop.body).kind.value;
    for (const plan of [api.textCleanup(bad), api.textFullCleanup(bad)]) {
        syntheticFlags(plan, [outer.scope.position, inner.scope.position], 1);
        assert.ok(
            plan.entries.some(entry => entry.changes.some(change => !change.value)),
            "clear on exhaustion",
        );
    }
}

export function projectedChanges(api) {
    const source = `
        type reference = boolean;
        @reference class Link {}
        function same(a: Link, b: Link): reference { return a === b; }
        export function run(): boolean {
            const link = new Link();
            const alias: borrow<Link> = link;
            return same(alias, link) && !same(link, new Link());
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const none = api.textCleanup(body);
    const all = api.textFullCleanup(body);
    assert.ok(none.regions.every(region => region === null));
    assert.ok(none.entries.every(entry => entry.changes.length === 0 && entry.sample.length === 0));
    const setters = all.entries.filter(entry => entry.changes.some(change => change.value));
    assert.ok(setters.length > 0);
    for (const entry of setters) {
        const omitted = none.entries[entry.key.position];
        assert.deepEqual(entry.key, omitted.key);
        for (const change of entry.changes) {
            const region = all.regions[change.guard.scope.position];
            assert.ok(region.initial.some(bit => bit.guard.position === change.guard.position));
        }
    }
}

export function entryHomes(api) {
    const source = `
        async function tick(): Task<int32> { return 2; }
        export async function run(left: int32, items: owned<int32[]>, right: uint32): Task<int32> {
            const local = left;
            const extra = await tick();
            return left + items[right] + local + extra;
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const { parameters, homes } = body.signature;
    assert.deepEqual(
        homes.map(pair => pair.input),
        [parameters[0], parameters[2]],
    );
    assert.equal(new Set(homes.map(pair => pair.home.position)).size, 2);
    for (const { input, home } of homes) {
        assert.equal(home.owner.serial, body.owner.serial);
        assert.notEqual(home.position, input.position);
        const from = api.textBinding(body, input.position);
        const to = api.textBinding(body, home.position);
        assert.equal(to.name, from.name);
        assert.equal(to.storage.suspended, true);
        assert.equal(to.mode.access.label, "Value");
    }
}

export function awaitedAccess(api) {
    const source = `
        async function open(): Task<int32[]> { return [3, 7]; }
        async function index(): Task<uint32> { return 1; }
        export async function run(): Task<int32> {
            const values = await open();
            const at = await index();
            return values[at];
        }
    `;
    const selected = selection(api, { library: true, source }, "run");
    const body = api.textBody(selected, "run", null);
    const block = api.textStatement(body, body.root).kind;
    assert.equal(api.variantStatement(block), "Sequence");
    const accesses = block.value.children.slice(0, 2).map(id => {
        const item = api.textStatement(body, id).kind;
        assert.equal(api.variantStatement(item), "Declare");
        const input = item.value.initial;
        const wait = api.textExpression(body, input.expression).kind;
        assert.equal(api.variantExpression(wait), "Wait");
        const task = wait.value.task;
        assert.equal(api.variantExpression(api.textExpression(body, task.expression).kind), "Call");
        return api.variantAccess(task.access);
    });
    assert.deepEqual(accesses, ["MoveValue", "MoveValue"]);
}

export const indexedWait = `
    function next(): uint32 { return 0; }
    async function step(): Task<int32> { return 1; }
    function f(first: int32, second: int32): int32 { return first + second; }
    export async function run(xs: owned<int32[]>): Task<int32> {
        return f(xs[next()], await step());
    }
`;

export function indexedReading(api) {
    const selected = selection(api, { library: true, source: indexedWait }, "run");
    return bodyText(api, api.textBody(selected, "run", null));
}

// The library host supplies the actual broker module and its native contracts.
// Require shutdown as a root so an unrelated method called retire cannot pass.
export function brokerReading(api, assembly) {
    const selected = api.textSelection(assembly, "shutdown");
    const body = api.textBody(selected, "retire", "executor/broker.ts");
    compareBrokerExits(api, assembly, body);
    return bodyText(api, body);
}

export async function compareTexts(readings, folder) {
    for (const [name, text] of readings) {
        const expected = await readFile(new URL(name + ".txt", folder), "utf8");
        assert.equal(text, expected, name);
    }
}

// Read only selected statement events. A completion must name entry or installation
// in its own context, never a replacement, its operands or a later method call.
function installationMarks(api, body) {
    const marks = [];
    function visit(id) {
        const { kind, events } = api.textStatement(body, id);
        const tag = api.variantStatement(kind);
        const row = kind.value;
        const install = tag === "Store" || tag === "Update" ? row.install : null;
        const entry = id.position === body.root.position ? row.enter : null;
        for (const event of events) {
            const value = event.outcomes.value;
            const paths = Array.isArray(value) ? value : [value];
            const answers = paths.map(path => path.completesReceiver);
            assert.ok(answers.every(answer => typeof answer === "boolean"));
            if (event.point.phase === install?.phase || event.point.phase === entry?.phase) {
                assert.deepEqual(event.point, install ?? entry);
                marks.push(answers.sort());
            } else {
                assert.ok(answers.every(answer => !answer));
            }
        }
        if (tag === "Sequence") {
            row.children.forEach(visit);
        } else if (tag === "Branch") {
            visit(row.yes);
            if (row.no !== null) {
                visit(row.no);
            }
        } else if (tag === "Loop") {
            visit(row.body);
        } else if (tag === "Protected") {
            visit(row.body);
            if (row.handler !== null) {
                visit(row.handler.body);
            }
            if (row.finalizer !== null) {
                visit(row.finalizer);
            }
        }
    }
    visit(body.root);
    return marks;
}

export async function receiverCompletion(api) {
    const clone = await readFile(
        "test/cases/corpus/closures/callbacks/persistent/function-keeps-view-only-run.ts",
        "utf8",
    );
    const returned = selection(api, { library: true, source: clone }, "run");
    assert.deepEqual(installationMarks(api, api.textMethod(returned, "constructor", null)), [[false], [true]]);
    assert.deepEqual(installationMarks(api, api.textBody(returned, "s", null)), [[false]]);
    const both = await readFile(
        "test/cases/corpus/classes/constructor-access/changing-method-on-both-paths.ts",
        "utf8",
    );
    const selected = selection(api, { library: true, source: both }, "f");
    assert.deepEqual(installationMarks(api, api.textMethod(selected, "constructor", null)), [
        [false],
        [false],
        [true],
        [true],
    ]);
    assert.deepEqual(installationMarks(api, api.textMethod(selected, "add", null)), [[false], [false]]);
    assert.deepEqual(installationMarks(api, api.textBody(selected, "f", null)), [[false]]);

    function check(fields, writes, expected) {
        const source = `
            class A { ${fields} constructor(b: boolean) { ${writes} } }
            export function f(b: boolean): A { return new A(b); }
        `;
        const program = selection(api, { library: true, source }, "f");
        const constructor = api.textMethod(program, "constructor", null);
        assert.deepEqual(installationMarks(api, constructor), expected, writes);
    }
    check("", "", [[true]]);
    const fields = "n: int32; m: int32;";
    check(fields, "this.m = 0; if (b) { this.n = 1; } this.n = 2; this.m = 3;", [
        [false],
        [false],
        [true],
        [true],
        [false],
    ]);
    check(fields, "this.n = 0; if (b) { this.m = 1; } else { this.m = 2; } this.n += 3;", [
        [false],
        [false],
        [true],
        [true],
        [false],
    ]);
    check(fields, "this.n = 0; while (b) { this.m = 1; if (this.m > 1) { break; } } this.m = 2;", [
        [false],
        [false],
        [true],
        [true],
    ]);
    check(fields, `this.n = 0; try { if (b) { this.m = 1; throw new Error("stop"); } } finally { this.m = 2; }`, [
        [false],
        [false],
        [true],
        [false, true],
    ]);
    check(fields, `this.n = 0; try { if (b) { throw new Error("stop"); } this.m = 1; } catch (e) { this.m = 2; }`, [
        [false],
        [false],
        [true],
        [true],
    ]);
}

export function receiverReplacement(api) {
    const generic = `
        class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
        export function f(): Box<int32> { return new Box<int32>(1); }
    `;
    const box = selection(api, { library: true, source: generic }, "f");
    assert.deepEqual(installationMarks(api, api.textMethod(box, "constructor", null)), [[false], [true]]);

    const source = `import { started } from "./boundary";
        function* pending(fail: owned<boolean>): Sequence<int32> {
            try { yield 1; } finally { if (fail) { throw new Error("old"); } }
        }
        class A {
            n: int32; d: Sequence<int32>;
            constructor(b: boolean) {
                this.n = 0;
                if (b) { this.d = started(pending(b)); }
                this.d = started(pending(false));
            }
        }
        export function f(b: boolean): A { return new A(b); }
    `;
    const program = selection(api, { library: true, boundary: true, source }, "f");
    const body = api.textMethod(program, "constructor", null);
    assert.deepEqual(installationMarks(api, body), [[false], [false], [true], [true]]);
    const children = api.textStatement(body, body.root).kind.value.children;
    const last = api.textStatement(body, children.at(-1));
    const replacement = last.events.find(event => event.point.phase === last.kind.value.replace.phase);
    const key = replacement.outcomes.value.replacement;
    const plan = api.textFullCleanup(body);
    assert.deepEqual(plan.entries[key.position].install.at, last.kind.value.install);
    // Success and failure of the old end share the same completing installation.
    const writes = plan.generals
        .flatMap(group => group.steps)
        .filter(step => {
            const work = step.value.work;
            return work && api.variantWork(work) === "Install" && work.value.entry.position === key.position;
        });
    assert.equal(writes.length, 2);
}

export async function acquiredReads(api) {
    const source = await readFile(
        "test/cases/corpus/ownership/finish/when-leaving/fallthrough-return-loop-releases.ts",
        "utf8",
    );
    const selected = selection(api, { library: true, boundary: true, source }, "overwrite");
    const body = api.textBody(selected, "overwrite", null);
    const statement = id => api.textStatement(body, id).kind.value;
    const branch = statement(statement(body.root).children[2]);
    const arm = statement(branch.yes);
    const call = api.textExpression(body, arm.value.expression).kind.value;
    const input = call.inputs[0];
    const read = api.textExpression(body, input.expression);
    const point = read.kind.value.acquire;
    assert.equal(api.variantAccess(input.access), "MoveValue");
    assert.deepEqual(point.node.value, input.expression);
    assert.ok(point.phase < input.observe.phase);
    assert.deepEqual(input.handoff, call.handoff);
    const event = read.events.find(event => event.point.phase === point.phase);
    assert.equal(api.phaseName(event.phase), "Acquire");
    const key = event.outcomes.value.completed.value.transfer.entry;
    const changes = api.textFullCleanup(body).entries[key.position].changes;
    assert.deepEqual(
        changes.map(change => change.value),
        [false],
    );

    const field = `
        class Box { item: int32[]; constructor() { this.item = [9]; } }
        export function run(): int32[] {
            let box = new Box();
            const a = move(box.item);
            box.item = [3];
            return move(a);
        }
    `;
    const other = api.textBody(selection(api, { library: true, source: field }, "run"), "run", null);
    const children = api.textStatement(other, other.root).kind.value.children;
    const argument = api.textStatement(other, children[1]).kind.value.initial;
    const projection = api.textExpression(other, argument.expression);
    const member = projection.kind.value;
    assert.deepEqual(member.acquire.node.value, argument.expression);
    assert.ok(member.acquire.phase < argument.observe.phase);
    assert.equal(api.phaseName(projection.events[member.acquire.phase].phase), "Acquire");
    assert.equal(api.textExpression(other, member.base.expression).kind.value.acquire, null);

    for (const index of ["0", "n"]) {
        const source = `export function run(n: uint32): int32 { const a = [1, 2, 3]; return a[${index}]; }`;
        const array = api.textBody(selection(api, { library: true, source }, "run"), "run", null);
        const last = api.textStatement(array, array.root).kind.value.children.at(-1);
        const result = api.textStatement(array, last).kind.value.value;
        const element = api.textExpression(array, result.expression).kind.value;
        assert.equal(api.variantAccess(result.access), "CopyValue");
        assert.equal(element.acquire, null);
        assert.ok(element.part.value.bounds.phase < result.observe.phase);
    }
}

export async function traversalStorage(api) {
    function statements(body, tag) {
        return body.rows.statements.filter(row => api.variantStatement(row.kind) === tag).map(row => row.kind.value);
    }

    const program = `
        function* steps(): Sequence<int32> {
            try { yield 1; yield 2; } finally { throw new Error("close"); }
        }
        export function run(): void { for (const x of steps()) { break; } }
    `;
    const selected = selection(api, { library: true, source: program }, "run");
    const caller = api.textBody(selected, "run", null);
    const [loop] = statements(caller, "Traversal");
    assert.ok(loop.source.save);
    assert.notDeepEqual(loop.source.save, loop.item);
    assert.equal(loop.close, null);
    const cleanup = api.textFullCleanup(caller);
    const steps = cleanup.generals.flatMap(plan => plan.steps);
    const actions = steps.filter(step => api.variantStep(step) === "Action").map(step => step.value);
    const ordered = cleanup.regions.flatMap(region =>
        region && api.variantRegion(region.form) === "Ordered" ? region.form.value.ends : [],
    );
    const ends = [...actions, ...ordered].filter(end => api.variantWork(end.work) === "EndValue");
    assert.deepEqual(
        ends.map(end => end.work.value.value.root.value),
        [loop.source.save],
    );

    for (const [name, protocol] of [
        ["the-source-after-the-loop", "Elements"],
        ["a-text", "Scalars"],
        ["the-result-of-a-call", "Elements"],
    ]) {
        const source = await readFile("test/cases/corpus/concurrency/waiting/loops/" + name + ".ts", "utf8");
        const body = api.textBody(selection(api, { library: true, source }, "run"), "g", null);
        const [traversal] = statements(body, "Traversal");
        assert.equal(api.variantProtocol(traversal.protocol), protocol);
        const { index } = traversal.protocol.value;
        const saved = traversal.source.save;
        assert.ok(index && saved);
        assert.equal(new Set([index.position, saved.position, traversal.item.position]).size, 3);
        assert.equal(body.bindings[saved.position].storage.suspended, true);
        const position = body.bindings[index.position];
        assert.equal(position.storage.suspended, true);
        assert.equal(position.mutable, true);
        assert.notDeepEqual(position.type, body.bindings[traversal.item.position].type);
        const offers = statements(body, "Offer");
        assert.equal(offers.length, 2);
        for (const [i, offer] of offers.entries()) {
            const inside = i === 0 || name !== "the-source-after-the-loop";
            assert.ok(offer.waiting.cases.length > 0);
            for (const { live } of offer.waiting.cases) {
                for (const ref of [saved, index]) {
                    assert.deepEqual(
                        live.filter(item => item.position === ref.position),
                        inside ? [ref] : [],
                    );
                }
            }
        }
    }

    const nestedSource = `
        function* g(items: owned<int32[]>, text: owned<string>): Sequence<int32> {
            for (const n of items) {
                for (const c of text) { yield n; }
                yield n;
            }
        }
        export function run(): void { for (const n of g([4, 5], "ab")) { break; } }
    `;
    const nestedBody = api.textBody(selection(api, { library: true, source: nestedSource }, "run"), "g", null);
    const [outer, inner] = statements(nestedBody, "Traversal");
    const held = [outer, inner].flatMap(row => [row.source.save.position, row.protocol.value.index.position]);
    assert.equal(new Set(held).size, 4);
    const [both, onlyOuter] = statements(nestedBody, "Offer");
    for (const [offer, expected] of [
        [both, held],
        [onlyOuter, held.slice(0, 2)],
    ]) {
        assert.ok(offer.waiting.cases.length > 0);
        for (const { live } of offer.waiting.cases) {
            assert.deepEqual(
                held.filter(id => live.some(item => item.position === id)),
                expected,
            );
        }
    }
}
