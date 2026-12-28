import assert from "node:assert/strict";
import { before, test } from "node:test";
import { nameAll, stateFacts } from "../../../bootstrap/statements.mjs";
import { suspensionTests } from "./suspension.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/entry/externals.tsonic.ts", { roots: ["src/index.ts"] }); });

const range = count => Array.from({ length: count }, (_, i) => i);
const whole = { fails: false, thread: "any", requires: "nothing" };

function compile(entry, { native, named, refused = [], linux = null, extra = null, publicNative = false }) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(entry));
    api.addModule(project, "app", "native.ts", Buffer.from(native));
    nameAll(api, project, { instance: "app", module: "native.ts" }, native, named);
    api.addRoot(project, "app", "entry.ts");
    if (publicNative) api.addRoot(project, "app", "native.ts");
    if (extra !== null) api.addModule(project, "app", "other.ts", Buffer.from(extra));
    if (linux !== null) {
        api.wantedModules(project);
        api.activeModules(project, linux);
    }
    const result = api.checkSource(project);
    if (refused.length) {
        if (refused[0] === "IN10") {
            assert.equal(result.issue?.code, "IN10");
            assert.deepEqual([...result.diagnostics], []);
        } else assert.deepEqual([...result.diagnostics].map(row => row.code), refused);
        assert.equal(result.program, null);
        return null;
    }
    assert.deepEqual([...result.diagnostics].map(row => [row.code, row.site.line, row.site.column]), []);
    assert.ok(result.program, JSON.stringify([result.issue, result.limit]));
    return result.program;
}

test("a mutable slice lends elements on each exit while a list can be replaced", () => {
    function writes(type, fails, input, refused = []) {
        const native = `type Bytes = Slice<uint8>;\nexport declare function inspect(s: mut<${type}>): void;`;
        const named = [{ name: "inspect", id: "inspect", facts: { ...whole, fails, inputs: [{ escapes: "no", ...input }] } }];
        const entry = 'import { inspect } from "./native.ts";\nexport function run(): void { let a: uint8[] = [1]; inspect(a); }';
        const program = compile(entry, { native, named, refused });
        if (program !== null) return [api.inputWrites(program, false), api.inputWrites(program, true)];
    }
    assert.deepEqual(writes("Bytes", true, {}), ["contents", "contents"]);
    assert.deepEqual(writes("Slice<uint8>", false, {}), ["contents", "none"]);
    assert.deepEqual(writes("Bytes", true, { writes: ["none", "contents"] }), ["none", "contents"]);
    assert.deepEqual(writes("uint8[]", true, {}), ["replace", "replace"]);
    writes("Bytes", true, { writes: ["none", "replace"] }, ["EXTERNAL02"]);
    writes("Bytes", false, { writes: ["contents", "contents"] }, ["EXTERNAL02"]);
});

// The rows of a program with one file of external functions: the text of each application, and how often it is a value.
function rowsOf(native, inputs, entry) {
    const named = Object.entries(inputs).map(([name, inputs]) => ({ id: "native#" + name, name, facts: { ...whole, inputs } }));
    const program = compile(entry, { native, named });
    return range(api.externalCount(program)).map(i => {
        const actuals = range(api.argumentCount(program, i)).map(slot => api.argumentText(program, i, slot)).join(", ");
        const inputs = range(api.inputCount(program, i)).map(slot => api.inputText(program, i, slot)).join(", ");
        assert.equal(api.externalLink(program, i), "native#" + api.externalName(program, i));
        assert.equal(api.externalOwner(program, i), null);
        return api.externalName(program, i) + "<" + actuals + ">(" + inputs + "): " + api.resultText(program, i)
            + (api.externalEnds(program, i) ? "" : ", never ends") + (api.valueCount(program, i) > 0 ? ", a value" : "");
    });
}

const native = `export declare function make<T>(): T;
export declare function same<T>(x: owned<T>): T;
export declare function size<T>(): int32;
export declare function plain(n: int32): int32;
`;
const inputs = { make: [], same: [{ keeps: false, escapes: "result" }], size: [], plain: [{}] };
const names = 'import { make, same, size, plain } from "./native.ts";\n';

test("an external operation has one row for each application, in the order of first use", () => {
    assert.deepEqual(rowsOf(native, inputs, names + `
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 {
    const text = make<string>();
    const n = make<int32>() + make<int32>() + same(1);
    return n + size<int32>() + size<Point>() + same(new Point(n)).x;
}
`), ["make<string>(): string", "make<int32>(): int32", "same<int32>(int32): int32", "size<int32>(): int32", "size<Point>(): int32",
        "same<Point>(Point): Point"]);
});

test("a generic function gives its types to the external operations that it calls", () => {
    assert.deepEqual(rowsOf(native, inputs, names + `
function wrap<T>(x: owned<T>): T { return same<T>(move(x)); }
function use(f: (n: int32) => int32): int32 { return f(1); }
function each<T>(): int32 { return use((n) => size<T>()) + use(plain); }
export function run(): int32 { const text = wrap("a"); return wrap(1) + each<string>() + same(2); }
`).sort(), ["plain<>(int32): int32, a value", "same<int32>(int32): int32", "same<string>(string): string", "size<string>(): int32"]);
});

test("the contract of an application says whether it can end", () => {
    assert.deepEqual(rowsOf(native, inputs, names + "export function run(): int32 { make<never>(); }"), ["make<never>(): never, never ends"]);
});

function proofs(program, name) {
    const type = api.closedType(program, name);
    return [api.canSend(program, type), api.canShare(program, type)];
}

const use = { name: "use", id: "lib#0", facts: { ...whole, reenters: false, inputs: [{ escapes: "no" }] } };
const holder = { name: "Holder", id: "lib#1", facts: { category: "owner", release: "platform" } };

test("an external operation asks only for its explicit bounds, including forwarded ones", () => {
    for (const [bound, expected] of [[" extends Sendable", [true, false]], [" extends Shareable", [false, true]],
        [" extends Sendable & Shareable", [true, true]], ["", [false, false]]]) {
        const native = `export declare function use<T${bound}>(x: T): void;`;
        const program = compile(`import { use } from "./native.js";
class P {}
function pass<T${bound}>(x: T): void { use<T>(x); }
export function run(x: Shared<P>): void { pass<Shared<P>>(x); }`, { native, named: [use] });
        assert.deepEqual(proofs(program, "Shared<P>"), expected, bound);
        assert.deepEqual(proofs(program, "P"), [false, false]);
        assert.equal(api.instanceCount(program), 2);
    }
});

test("native class bounds use the declared position, also in a signature without a call", () => {
    const native = "export declare class Holder<A, B extends Sendable, C extends Shareable, D extends Sendable & Shareable> { private a: A[]; private b: B[]; private c: C[]; private d: D[]; }";
    const program = compile(`import { Holder } from "./native.js";
class P {} class Q {} class R {} class S {}
export function run(h: Holder<P, Q, R, S>): void {}`, { native, named: [holder] });
    assert.deepEqual(proofs(program, "P"), [false, false]);
    assert.deepEqual(proofs(program, "Q"), [true, false]);
    assert.deepEqual(proofs(program, "R"), [false, true]);
    assert.deepEqual(proofs(program, "S"), [true, true]);
    assert.equal(api.instanceCount(program), 1);
});

test("method checks still decide which native applications have a proof", () => {
    const changing = "class A { m(this: mut<A>, k: () => void): void { k(); } }";
    for (const cap of ["Shareable", "Sendable"]) {
        const native = `export declare function use<T extends ${cap}>(x: T): void;`;
        const options = { native, named: [use], refused: cap === "Sendable" ? ["SEND01"] : [] };
        const program = compile(`import { use } from "./native.js"; ${changing}
export function run(a: A): void { use<A>(a); }`, options);
        if (cap === "Shareable") assert.deepEqual(proofs(program, "A"), [false, true]);
    }
    const native = "export declare function use<T extends Sendable>(x: T): void; export declare function local(): void;";
    const local = { name: "local", id: "lib#2", facts: { ...whole, thread: "program", reenters: false, inputs: [] } };
    compile(`import { use, local } from "./native.js";
class A { @drop end(this: mut<A>): void { local(); } }
export function run(a: A): void { use<A>(a); }`, { native, named: [use, local], refused: ["SEND01"] });
});

test("implicit numeric facts, uncalled operations and source bounds do not request native proofs", () => {
    const native = "export declare function use<T extends int32 | float64>(x: T): void; export declare function other<T extends Shareable>(x: T): void;";
    const other = { ...use, name: "other", id: "lib#3" };
    const program = compile(`import { use, other } from "./native.js";
class P {} interface R { get(): P; }
function check<T extends Sendable>(v: T): void {}
function skipped(p: P): void { other<P>(p); }
export function run(x: int32, r: R): void { use<int32>(x); check<int32>(x); }`,
        { native, named: [use, other] });
    assert.deepEqual(proofs(program, "P"), [false, false]);
    assert.deepEqual(proofs(program, "int32"), [false, false]);
});

test("an unselected overload cannot supply a native proof", () => {
    const native = `export declare function choose<T extends Sendable>(x: T, flag: boolean): void;
export declare function choose<T extends Shareable>(x: T, n: int32): void;`;
    const named = ["boolean", "int32"].map((type, i) => ({ name: `choose(T, ${type})`, id: "choice" + i,
        facts: { ...whole, reenters: false, inputs: [{ escapes: "no" }, { escapes: "no" }] } }));
    const program = compile(`import { choose } from "./native.js";
class Item {}
export function run(item: Item): void { choose<Item>(item, 1); }`, { native, named });
    assert.deepEqual(proofs(program, "Item"), [false, true]);
});

test("selection reads an empty body and a scalar return without requiring unused layouts", () => {
    for (const source of ["export function read(): void {}", "export function add(a: int32, b: int32): int32 { return a + b; }"]) {
        assert.equal(api.selectedBody(compile(source, { native: "", named: [] })), true);
    }
});

test("type contents keep field positions and method requirement identities", () => {
    const method = "interface Calc { apply(n: int32): int32; } export function run(x: Calc): void {}";
    const field = "class Box { fn: (n: int32) => int32; constructor(fn: owned<(n: int32) => int32>) { this.fn = move(fn); } }"
        + " export function run(x: Box): void {}";
    assert.equal(api.signaturePath(compile(method, { native: "", named: [] }), true), true);
    assert.equal(api.signaturePath(compile(field, { native: "", named: [] }), false), true);
});

test("an unknown callable or interface can fail on end even inside an owned part", () => {
    const cases = [
        "export function run(x: owned<() => void>): void {}",
        "interface Shape { area(): int32; } export function run(x: owned<Shape>): void {}",
        "class Box { fn: () => void; constructor(fn: owned<() => void>) { this.fn = move(fn); } } export function run(x: owned<Box>): void {}",
    ];
    for (const source of cases) assert.equal(api.fallibleInput(compile(source, { native: "", named: [] })), true, source);
    assert.equal(api.fallibleInput(compile("export function run(x: owned<int32>): void {}", { native: "", named: [] })), false);
});

test("active constant type selects the text component of a union", () => {
    const program = compile('const c: string | int32 = "x"; export function read(): string | int32 { return c; }', { native: "", named: [] });
    assert.equal(api.activeText(program), true);
});

test("optional binding paths follow payloads and arguments without indexing union arms", () => {
    for (const type of ["string[] | null", "null | string[]"]) {
        const program = compile(`export function f(xs: ${type}): void {}`, { native: "", named: [] });
        assert.equal(api.optionalPath(program), true);
    }
});

test("external failure facts distinguish entry, execution and closing", () => {
    const native = "export declare function tick(): Task<void>;";
    for (const [facts, expected] of [[{ failsclose: false }, [false, true, false]], [{ failslater: false }, [false, false, true]]]) {
        const named = [{ id: "tick", name: "tick", facts: { ...whole, ...facts } }];
        const program = compile('import { tick } from "./native"; export function start(): Task<void> { return tick(); }', { native, named });
        assert.deepEqual([api.entryFailure(program), api.executionFailure(program), api.closeFailure(program)], expected);
    }
});

test("value equality needs a fact on the same external type and never supplies identity", () => {
    const native = "export declare class A implements ImplicitlyCopyable {} export declare class B implements ImplicitlyCopyable {}";
    const entry = (type, op) => `import { A, B } from "./native.js";
export function run(a: A, b: ${type}): boolean { return a ${op} b; }`;
    const names = facts => ["A", "B"].map(name => ({ id: name, name, facts }));
    const named = names({ category: "value", equality: true });
    for (const op of ["===", "!=="]) {
        compile(entry("A", op), { native, named });
        compile(entry("B", op), { native, named, refused: ["BODY03"] });
        compile(entry("A", op), { native, named: names({ category: "value" }), refused: ["BODY03"] });
    }
    const use = 'import { A } from "./native.js"; export function run(value: A): void {}';
    for (const [declaration, facts] of [
        ["export declare class A implements ImplicitlyCopyable {}", { category: "handle" }],
        ["export declare class A {}", { category: "owner", release: "platform" }]
    ]) {
        const describe = equality => [{ id: "A", name: "A", facts: { ...facts, equality } }];
        compile(use, { native: declaration, named: describe(false) });
        compile(use, { native: declaration, named: describe(true), refused: ["EXTERNAL02"] });
    }
});

test("a foreign call needs the body of each actual operation, including forwarded void calls", () => {
    const native = `export declare function start<T extends Sendable>(work: owned<() => T>): Task<T>;
export declare function local(): void;`;
    const start = { id: "start", name: "start", facts: { ...whole, fails: true, failslater: true, failsclose: true,
        reenters: false, types: [{ takes: "any" }], inputs: [{ keeps: true, accepts: "native", calls: ["during", "later", "foreign"] }] } };
    const named = [start, { id: "local", name: "local", facts: { ...whole, reenters: false, thread: "program" } }];
    const source = `import { start, local } from "./native.js";
function safe(): void {}
function tied(): void { local(); }
function forward<T extends Sendable>(op: owned<() => T>): Task<T> { return start(move(op)); }
`;
    compile(source + "export function run(): Task<void> { return forward(safe); }", { native, named });
    compile(source + "export function run(): Task<int32> { return forward((): int32 => 7); }", { native, named });
    compile(source + `export function run(b: boolean): Task<void> {
        if (b) return forward(safe);
        return forward(tied);
    }`, { native, named, refused: ["SEND01"] });
    compile(source + "export function run(op: owned<() => void>): Task<void> { return forward(move(op)); }",
        { native, named, refused: ["SEND01"] });
    const repeated = { ...start, facts: { ...start.facts, inputs: [
        { keeps: true, accepts: "native", calls: ["during", "repeated", "foreign"] }
    ] } };
    compile('import { start } from "./native.js"; export function run(): Task<void> { return start((): void => {}); }',
        { native, named: [repeated, named[1]], refused: ["LINK10"] });
});

test("a native callback result loses only the loan positions absent from its closed owner", () => {
    const native = `export declare class Handle<T> { private items: T[]; }
export declare function spawn<T extends Sendable>(work: owned<() => T>): origins<Handle<T>, work>;`;
    const named = [
        { name: "Handle", id: "holder", facts: { category: "owner", release: "platform" } },
        { name: "spawn", id: "spawn", facts: { ...whole, fails: true, reenters: true, types: [{ takes: "any" }],
            inputs: [{ keeps: true, accepts: "native", calls: ["during", "later", "foreign"], escapes: "result" }] } }
    ];
    const entry = `import { spawn } from "./native.ts";
export function run(pid: int32): void {
    spawn(move((): int32 => pid));
    spawn(move((): boolean => pid === 0));
    spawn(move((): int32 => pid));
}`;
    const program = compile(entry, { native, named });
    const results = range(api.externalCount(program)).filter(i => api.externalName(program, i) === "spawn")
        .map(i => api.resultText(program, i));
    assert.deepEqual(results, ["Handle<int32>", "Handle<boolean>"]);
    assert.equal(api.startsTask(program), false);
});

test("a single foreign callback reaches its supplied body and keeps unknown suppliers conservative", () => {
    const native = "export declare function apply(work: owned<() => int32>): void;";
    const input = { keeps: true, accepts: "native", calls: ["during", "later", "foreign"] };
    const named = [{ name: "apply", id: "apply", facts: { ...whole, reenters: true, fails: true, inputs: [input] } }];
    const entry = `import { apply } from "./native.ts";
export function run(pid: int32): int32 {
    try { apply(move((): int32 => pid)); }
    catch { return -1; }
    return pid;
}`;
    const check = (source, expected) => assert.equal(api.startsTask(compile(source, { native, named })), expected);
    check(entry, false);
    check(entry.replace("pid: int32", "pid: int32, other: owned<() => int32>"), true);
    check(entry.replace("=> pid", "=> { const task = tick(); return pid; }") + " async function tick(): Task<void> {}", true);
});

test("the checked runtime role survives a local name and rejects incompatible declarations", () => {
    const facts = { ...whole, thread: "program", reenters: false, fails: true, runtime: "loop.idle" };
    const entry = 'import { elapsed } from "./native.ts"; export function read(): int64 { return elapsed(); }';
    const native = "export declare function elapsed(): int64;";
    const named = row => [{ name: "elapsed", id: "independent", facts: row }];
    assert.equal(api.runtimeRole(compile(entry, { native, named: named(facts) }), 0), "loop.idle");
    assert.equal(api.runtimeRole(compile(entry, { native, named: named(whole) }), 0), null);
    for (const patch of [{ thread: "any" }, { reenters: true }, { fails: false }, { runtime: "io.endpoint" },
        { runtime: "timer.start" }, { runtime: "diagnostics.stack" }]) {
        compile(entry, { native, named: named({ ...facts, ...patch }), refused: ["EXTERNAL02"] });
    }
    compile(entry, { native, named: named({ ...facts, runtime: "unlisted" }), refused: ["IN10"] });
});

test("unfilled storage requires a Plain element and a caller obligation", () => {
    const native = "export declare function buffer<T extends Plain>(size: uint32): T[];";
    const entry = 'import { buffer } from "./native.ts"; export function run(): void {}';
    const facts = { ...whole, runtime: "memory.list", reenters: false, fails: true,
        requires: { text: "Initialize all elements before use." }, types: [{ takes: "any" }], inputs: [{}] };
    const named = row => [{ name: "buffer", id: "allocate", facts: row }];
    compile(entry, { native, named: named(facts) });
    compile(entry, { native, named: named({ ...facts, requires: "nothing" }), refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace(" extends Plain", ""), named: named(facts), refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("T[]", "int32[]"), named: named(facts), refused: ["EXTERNAL02"] });
});

test("no calls through a result covers hidden places without excusing an input", () => {
    const native = "export declare function keep<T>(create: owned<() => T>): Shared<T>;";
    const entry = `import { keep } from "./native.ts";
class Listener { readonly call: origins<() => void, callback>; constructor(callback: owned<() => void>) { this.call = move(callback); } }
class History { listener: Weak<Listener> | null; constructor() { this.listener = null; } }
class Timeline { readonly history: Mutex<History>; constructor() { this.history = new Mutex<History>(new History()); } }
function create(): Timeline { return new Timeline(); }
export function use(): void { const owner = keep<Timeline>(create); }`;
    const facts = { ...whole, thread: "program", fails: true, reenters: true, types: [{ takes: "any" }],
        inputs: [{ calls: ["during"], accepts: "passes", keeps: false }] };
    const named = row => [{ name: "keep", id: "hold", facts: row }];
    const quiet = { ...facts, callsThroughResult: "none" };
    compile(entry, { native, named: named(facts), refused: ["LINK10"] });
    compile(entry, { native, named: named(quiet) });
    compile(entry, { native, named: named({ ...quiet, inputs: [{}] }), refused: ["LINK10"] });
    const bound = compile(entry, { native, named: named({ ...quiet, runtime: "loop.slot" }) });
    assert.equal(api.runtimeRole(bound, 0), "loop.slot");
    compile(entry, { native, named: named({ ...facts, runtime: "loop.slot" }), refused: ["EXTERNAL02"] });
    compile(entry, { native, named: named({ ...quiet, callsThroughResult: "later" }), refused: ["IN10"] });
});

test("a process slot shares one type across threads and consumes the factory on this caller", () => {
    const native = "export declare function keep<T extends Sendable & Shareable>(make: owned<() => T>): Shared<T>;";
    const entry = `import { keep } from "./native.ts";
class State { readonly index: int32; constructor() { this.index = 1; } }
function make(): State { return new State(); }
export function run(): int32 { const owner = keep<State>(make); return owner.value.index; }`;
    const facts = { ...whole, fails: true, reenters: true, types: [{ takes: "any" }], runtime: "process.slot",
        callsThroughResult: "none", inputs: [{ calls: ["during"], accepts: "passes", keeps: false }] };
    const named = changes => [{ name: "keep", id: "process", facts: { ...facts, ...changes } }];
    const program = compile(entry, { native, named: named({}) });
    assert.equal(api.runtimeRole(program, 0), "process.slot");
    assert.equal(api.startsTask(program), false);
    const async = "async function tick(): Task<void> {}";
    for (const [source, expected] of [
        [entry.replace("return new State();", "const task = tick(); return new State();") + async, true],
        [entry.replace("run()", "run(factory: owned<() => State>)").replace("(make);", "(move(factory));"), true],
        [entry.replace("(make);", "(() => new State());"), false],
        [entry.replace("(make);", "(() => { const task = tick(); return new State(); });") + async, true],
    ]) {
        const checked = compile(source, { native, named: named({}) });
        assert.equal(api.startsTask(checked), expected, source);
    }
    for (const invalid of [native.replace("Sendable & ", ""), native.replace(" & Shareable", ""),
        native.replace(" extends Sendable & Shareable", ""), native.replace("Shared<T>", "T")]) {
        compile(entry, { native: invalid, named: named({}), refused: ["EXTERNAL02"] });
    }
    for (const changes of [{ thread: "program" }, { fails: false }, { reenters: false },
        { inputs: [{ calls: ["during"], accepts: "passes", keeps: true }] }]) {
        compile(entry, { native, named: named(changes), refused: ["EXTERNAL02"] });
    }
});

test("a no-call promise conflicts with positive result calls", () => {
    const native = "export declare function subscribe(): (listener: owned<() => void>) => void;";
    const entry = 'import { subscribe } from "./native.ts"; export function use(): void { subscribe(); }';
    const facts = { ...whole, callsThroughResult: "none" };
    const named = row => [{ name: "subscribe", id: "outer", facts: row }];
    compile(entry, { native, named: named(facts) });
    compile(entry, { native, named: named({ ...facts, result: [{ calls: ["during"], accepts: "native" }] }),
        refused: ["EXTERNAL02"] });
});

test("a worker preserves the owned argument as a possible origin of its generic result", () => {
    const native = `export declare function start<I extends Sendable, T extends Sendable>(
        input: owned<I>, operation: owned<(input: owned<I>) => T>
    ): Task<T>;`;
    const entry = 'import { start } from "./native.ts"; export function run(): void {}';
    const facts = { ...whole, runtime: "task.spawn", fails: true, failslater: true, failsclose: true, reenters: false,
        types: [{ takes: "any" }, { takes: "any" }],
        inputs: [{ keeps: true }, { keeps: true, calls: ["during", "later", "foreign"], accepts: "native" }] };
    const named = [{ name: "start", id: "worker", facts }];
    compile(entry, { native, named });
    compile(entry, { native: native.replace("=> T", "=> I"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("I extends Sendable", "I"), named, refused: ["EXTERNAL02"] });
});

suspensionTests(compile, whole);

test("the target query is a typed imported operation and never a reserved identifier", () => {
    const entry = 'import { choose } from "./native.ts"; export function read(): boolean { return choose(); }';
    const native = "export declare function choose(): boolean;";
    const facts = { ...whole, runtime: "target.linux", reenters: false };
    const named = [{ name: "choose", id: "system", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "target.linux");
    compile(entry, { native: native.replace("boolean", "int32"), named, refused: ["EXTERNAL02"] });
});

test("the pointer cast changes only the Plain element on the same address type", () => {
    const native = `export declare class Address<T extends Plain> implements ImplicitlyCopyable {
        cast<U extends Plain>(): Address<U>;
        read(): T;
    }`;
    const operation = { ...whole, reenters: false, receiver: {}, inputs: [] };
    const named = [
        { name: "Address", id: "p", facts: { runtime: "pointer.Pointer", category: "handle", identity: true, types: [{ takes: "any" }] } },
        { name: "Address.cast", id: "c", facts: { ...operation, runtime: "pointer.cast", types: [{ takes: "any" }] } },
        { name: "Address.read", id: "r", facts: { ...operation, runtime: "pointer.read", requires: { text: "Read a live aligned element." } } },
    ];
    const entry = 'import { Address } from "./native.ts"; ';
    const run = entry + "export function run(p: Address<uint32> | null): Address<uint8> | null { return p === null ? null : p.cast<uint8>(); }";
    compile(run, { native, named });
    compile(entry + "export function run(p: Address<uint32>): void { p.cast<string>(); }",
        { native, named, refused: ["BOUND01"] });
    const access = entry + "export function run(p: Address<uint32>): uint8 { const q = p.cast<uint8>(); return q.read(); }";
    compile(access, { native, named, refused: ["UNSAFE01"] });
    compile(access.replace("q.read()", "unsafe(() => q.read())"), { native, named });
    for (const wrong of ["cast<U extends Plain>(): Address<T>", "cast<U extends Plain>(): U",
        "cast<U extends Plain>(n: int32): Address<U>", "cast<U extends Plain>(): Address<U> | null"]) {
        compile(entry + "export function run(): void {}", {
            native: native.replace("cast<U extends Plain>(): Address<U>", wrong), named, refused: ["EXTERNAL02"],
        });
    }
    for (const bad of [{ thread: "program" }, { fails: true }, { reenters: true }, { requires: { text: "Extra." } }]) {
        compile(entry + "export function run(): void {}", {
            native, named: named.map(row => row.id === "c" ? { ...row, facts: { ...row.facts, ...bad } } : row), refused: ["EXTERNAL02"],
        });
    }
});

test("a native reader offers a loan or the exact raw address at the same input", () => {
    function choose(expression) {
        const project = api.createProject(false);
        api.limitSource(project, 4, 100000, 10000, 100);
        api.limitAnalysis(project, 128, 1000000, 100);
        api.limitEvaluation(project, 1000, 64, 10000);
        const entry = `import { Address } from "./native.ts";
            import { bind, Record } from "sys";
            export function run(p: Address<uint64>, r: Record): void { ${expression}; }`;
        api.addModule(project, "app", "entry.ts", Buffer.from(entry));
        api.addRoot(project, "app", "entry.ts");
        const text = "export declare class Address<T extends Plain> implements ImplicitlyCopyable { cast<U extends Plain>(): Address<U>; }";
        api.addModule(project, "app", "native.ts", Buffer.from(text));
        const types = [{ takes: "any" }];
        nameAll(api, project, { instance: "app", module: "native.ts" }, text, [
            { name: "Address", id: "p", facts: { runtime: "pointer.Pointer", category: "handle", identity: true, types } },
            { name: "Address.cast", id: "c", facts: { ...whole, reenters: false, runtime: "pointer.cast", types, receiver: {}, inputs: [] } },
        ]);
        api.mapModule(project, "app", "sys", "system", "m");
        api.describeModule(project, "system", "m", "sys", "1");
        api.referRole(project, "Local", "pointer.Pointer");
        api.declareType(project, "r", "Record", "sockaddr", "export declare class Record implements ImplicitlyCopyable, Plain");
        api.stateFact(project, "r", "whole", 0, "category", "value");
        api.declareMember(project, "r.family", "family", "family: uint16;");
        for (const [id, type] of [["loan", "Record"], ["raw", "Local<Record>"]]) {
            api.declareItem(project, id, "bind", "bind", "export declare function bind(value: " + type + "): void;");
            stateFacts(api, project, id, { ...whole, reenters: false, requires: { text: "Supply a live record." }, inputs: [{ escapes: "no" }] });
        }
        const result = api.checkSource(project);
        assert.equal(result.issue, null);
        return result;
    }
    for (const arg of ["r", "p.cast<Record>()"]) {
        const accepted = choose("unsafe(() => bind(" + arg + "))");
        assert.ok(accepted.program, JSON.stringify(accepted.diagnostics));
        assert.deepEqual(choose("bind(" + arg + ")").diagnostics.map(row => row.code), ["UNSAFE01"]);
    }
    assert.deepEqual(choose("unsafe(() => bind(p))").diagnostics.map(row => row.code), ["CALL03"]);
});

test("machine pointer members bind the receiver element and require the caller proof", () => {
    const native = `export declare class Address<T extends Plain> implements ImplicitlyCopyable {
        read(): T;
        write(value: T): void;
        offset(distance: int64): Address<T>;
    }`;
    const entry = 'import { Address } from "./native.ts"; export function run(): void {}';
    const operation = { ...whole, reenters: false, requires: { text: "Use a live aligned address within the block." }, receiver: {} };
    const named = [
        { name: "Address", id: "p", facts: { runtime: "pointer.Pointer", category: "handle", identity: true, types: [{ takes: "any" }] } },
        ...["read", "write", "offset"].map(name => ({ name: "Address." + name, id: name, facts: {
            ...operation, runtime: "pointer." + name, inputs: name === "read" ? [] : name === "write" ? [{ escapes: "no" }] : [{}]
        }}))
    ];
    compile(entry, { native, named });
    compile(entry, { native: native.replace("read(): T", "read(): int32"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("int64", "uint32"), named, refused: ["EXTERNAL02"] });
    named[1].facts.requires = "nothing";
    compile(entry, { native, named, refused: ["EXTERNAL02"] });
});

test("the address of a slice keeps the checked read or mutable mode and needs unsafe", () => {
    const native = `export declare class Address<T extends Plain> implements ImplicitlyCopyable {}
        export declare function first<T extends Plain>(data: Slice<T>): Address<T>;`;
    const entry = `import { first } from "./native.ts";
        export function run(data: Slice<uint8>): void {
            const ptr = unsafe(() => first<uint8>(data));
        }`;
    const types = [{ takes: "any" }];
    const named = [
        { name: "Address", id: "p", facts: { runtime: "pointer.Pointer", category: "handle", identity: true, types } },
        { name: "first", id: "a", facts: { ...whole, types, runtime: "pointer.address", reenters: false,
            requires: { text: "Preserve lifetime, stability, bounds and access." }, inputs: [{ escapes: "no" }] } }
    ];
    compile(entry, { native, named });
    compile(entry.replace("unsafe(() => first<uint8>(data))", "first<uint8>(data)"), { native, named, refused: ["UNSAFE01"] });
    const unused = 'import { first } from "./native.ts"; export function run(): void {}';
    compile(unused, { native: native.replace("Slice<T>", "owned<Slice<T>>"), named, refused: ["SIG11"] });
    compile(unused, { native: native.replace("Slice<T>", "Slice<uint8>"), named, refused: ["EXTERNAL02"] });
    const writable = native.replace("Slice<T>", "mut<Slice<T>>");
    named[1].facts.inputs[0].writes = ["none", "none"];
    compile(entry, { native: writable, named, refused: ["ACCESS01"] });
    const changed = entry.replace("data: Slice<uint8>", "data: mut<Slice<uint8>>");
    compile(changed, { native: writable, named });
    compile(changed.replace("unsafe(() => first<uint8>(data))", "first<uint8>(data)"),
        { native: writable, named, refused: ["UNSAFE01"] });
    named[1].facts.requires = "nothing";
    compile(unused, { native: writable, named, refused: ["EXTERNAL02"] });
});

test("one GPU launch uses the checked position and the same grid", () => {
    const native = `export declare class Stream implements ImplicitlyCopyable {}
export class Axes implements Plain, ImplicitlyCopyable {
    readonly x: uint32; readonly y: uint32; readonly z: uint32;
    constructor(n: uint32) { this.x = n; this.y = n; this.z = n; }
}
export class Size implements Plain, ImplicitlyCopyable {
    readonly groups: Axes; readonly threads: Axes;
    constructor(d: Axes) { this.groups = d; this.threads = d; }
}
export declare class Wave implements ImplicitlyCopyable {
    readonly lane: uint32; readonly size: uint32; readonly index: uint32;
}
export declare class Position implements ImplicitlyCopyable {
    readonly index: uint32; readonly global: Axes; readonly group: Axes;
    readonly thread: Axes; readonly grid: Size; readonly wave: Wave;
}
export declare function enqueue(q: Stream, g: Size, kernel: (at: Position) => void): void;`;
    const entry = 'import { enqueue } from "./native.ts"; export function run(): void {}';
    const named = Object.entries({
        Stream: { category: "handle", identity: true, sendable: false, shareable: false },
        Wave: { category: "value", device: true, deviceFeature: "waves" },
        Position: { category: "value", device: true, runtime: "gpu.at" },
        "Position.group": { deviceRole: "uniform" }, "Position.grid": { deviceRole: "uniform" },
        "Wave.size": { deviceRole: "uniform" },
        enqueue: { ...whole, runtime: "gpu.launch", thread: "program", fails: true, reenters: false,
            inputs: [{}, {}, { escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }] }
    }).map(([name, facts]) => ({ name, id: name, facts }));
    compile(entry, { native, named });
    compile(entry, { native: native.replace("g: Size", "g: Axes"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("lane: uint32", "lane: int32"), named, refused: ["EXTERNAL02"] });
});

test("failure detail reads one Error and returns an owned optional nominal value", () => {
    const native = "export class D {}\nexport declare function inspect(error: Error): D | null;";
    const entry = 'import { inspect } from "./native.ts"; export function run(e: Error): void { const d = inspect(e); }';
    const facts = { ...whole, runtime: "failure.detail", reenters: false, inputs: [{ escapes: "no" }] };
    const named = [{ name: "inspect", id: "inspection", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "failure.detail");
    for (const invalid of [native.replace("D | null", "D"), native.replace("D | null", "string | null"),
        native.replace("error: Error", "error: string")]) {
        compile(entry, { native: invalid, named, refused: ["EXTERNAL02"] });
    }
    for (const invalid of [{ reenters: true }, { fails: true }]) {
        compile(entry, { native, named: [{ ...named[0], facts: { ...facts, ...invalid } }], refused: ["EXTERNAL02"] });
    }
});

test("an uncaught failure transfers its owned report to the listener path", () => {
    const native = "export declare function uncaught(error: owned<Error>): void;";
    const entry = 'import { uncaught } from "./native.ts"; export function run(e: owned<Error>): void { uncaught(move(e)); }';
    const facts = { ...whole, runtime: "task.uncaught", reenters: true, thread: "program", inputs: [{ keeps: true }] };
    const named = [{ name: "uncaught", id: "offer", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "task.uncaught");
    const unused = 'import { uncaught } from "./native.ts"; export function run(): void {}';
    compile(unused, { native: native.replace("owned<Error>", "Error"),
        named: [{ ...named[0], facts: { ...facts, inputs: [{ escapes: "no" }] } }], refused: ["EXTERNAL02"] });
    for (const change of [{ fails: true }, { thread: "any" }, { reenters: false }, { inputs: [{ keeps: false }] }]) {
        compile(unused, { native, named: [{ ...named[0], facts: { ...facts, ...change } }], refused: ["EXTERNAL02"] });
    }
});

test("only exclusive contents access can mark the original report offered", () => {
    const native = "export declare function claim(error: mut<Error>): boolean;";
    const entry = 'import { claim } from "./native.ts"; export function take(e: mut<Error>): boolean { return claim(e); }';
    const inputs = [{ escapes: "no", writes: ["contents", "none"] }];
    const facts = { ...whole, runtime: "failure.claim", inputs, reenters: false };
    const named = [{ name: "claim", id: "mark", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "failure.claim");
    compile(entry.replace("e: mut<Error>", "e: Error"), { native, named, refused: ["ACCESS01"] });
    const unused = 'import { claim } from "./native.ts"; export function run(): void {}';
    for (const change of [{ fails: true }, { thread: "program" }, { reenters: true }, { inputs: [{ escapes: "no" }] },
        ...["none", "replace"].map(write => ({ inputs: [{ escapes: "no", writes: [write, "none"] }] }))]) {
        compile(unused, { native, named: [{ ...named[0], facts: { ...facts, ...change } }], refused: ["EXTERNAL02"] });
    }
    for (const wrong of [native.replace("boolean", "int32"), native.replace("mut<Error>", "mut<int32>")]) {
        compile(unused, { native: wrong, named, refused: ["EXTERNAL02"] });
    }
    compile(unused, { native: native.replace("mut<Error>", "Error"),
        named: [{ ...named[0], facts: { ...facts, inputs: [{ escapes: "no" }] } }], refused: ["EXTERNAL02"] });
});

test("typed failure construction distinguishes an absent code from no detail", () => {
    const native = "export declare function raise(kind: uint32 | null, code: int32 | string | null, message: string, place: string): never;";
    const entry = 'import { raise } from "./native.ts"; export function fail(): void { raise(null, null, "test", "origin"); }';
    const facts = { ...whole, runtime: "failure.host", fails: true, ends: false, reenters: false, inputs: range(4).map(() => ({ escapes: "no" })) };
    const named = [{ name: "raise", id: "fault", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "failure.host");
    for (const invalid of [native.replace("never", "void"), native.replace("int32 | string", "uint32 | string")]) {
        compile(entry, { native: invalid, named, refused: ["EXTERNAL02"] });
    }
});

test("a program-thread archive entry cannot be reached by a Sendable method", () => {
    const native = "export declare function use<T extends Sendable>(x: T): void; export declare function local(): void;";
    const entry = `import { use, local } from "./native.js";
        class A { work(): void { unsafe(() => local()); } }
        export function run(a: A): void { use<A>(a); }`;
    const facts = { ...whole, foreign: { symbol: "local", archive: "host" }, reenters: false,
        requires: { text: "Use the selected host." }, inputs: [] };
    for (const thread of ["any", "program"]) {
        const local = { name: "local", id: "lib#2", facts: { ...facts, thread } };
        compile(entry, { native, named: [use, local], refused: thread === "any" ? [] : ["SEND01"] });
    }
});

test("only a fixed system choice can remove the last use of a platform request", () => {
    const native = `export declare function linux(): boolean;
        export declare function watch(): int32;
        export declare function spare(): int32;`;
    const named = [
        { name: "linux", id: "os", facts: { ...whole, runtime: "target.linux", reenters: false } },
        ...["watch", "spare"].map(name => ({ name, id: name, facts: { ...whole, foreign: { module: "libc", name } } }))
    ];
    const check = (entry, linux, expected, options = {}) => {
        const program = compile(entry, { native, named, linux, ...options });
        assert.deepEqual(range(api.requestCount(program)).map(i => api.moduleRequest(program, i, 0)), expected, entry);
    };
    const imports = 'import { linux as os, watch as get, spare } from "./native.ts";';
    const branch = imports + 'export function run(): void { if (os()) get(); }';
    const all = ["watch", "spare"];
    check(branch, null, all);
    check(branch, true, all);
    check(branch, false, ["spare"]);
    check(imports + "export function run(): void {}", false, all);
    check(branch + "export { get };", false, all);
    check(branch + "export function read(): int32 { return get(); }", false, all);
    check(branch + "export function pass(): () => int32 { return get; }", false, all);
    check(branch, false, all, { publicNative: true });
    check(imports + "export function run(get: () => int32): void { if (os()) get(); }", false, all);
    check(imports + "export function run(os: () => boolean): void { if (os()) get(); }", false, all);
    check(imports + "export function run(): void { if (!os()) return; get(); }", false, ["spare"]);
    check('import { linux } from "./native.ts"; import * as n from "./native.ts";' +
        'export function run(): void { if (linux()) n.watch(); }', false, ["spare"]);
    check(branch + 'import * as n from "./native.ts"; export function keep(): int32 { return n.watch(); }', false, all);
    check(branch + 'import { other } from "./other.ts";', false, all, {
        extra: 'import { watch as see } from "./native.ts"; export function other(): int32 { return see(); }'
    });
    check(branch + 'import { other } from "./other.ts";', false, all, {
        extra: 'export { watch as other } from "./native.ts";'
    });
    check(imports + 'export function run(): void {}', false, ["spare"], {
        native: native + 'export function local(): void { if (linux()) watch(); }'
    });
    const wrong = named.map(row => row.id === "watch" ? { ...row, facts: { ...row.facts, runtime: "failure.host" } } : row);
    compile(branch, { native, named: wrong, linux: false, refused: ["EXTERNAL02"] });
});

test("an inactive platform declaration does not request a system-only native record", () => {
    const native = `import type { kevent } from "libc";
        export declare function linux(): boolean;
        export declare function kevent_(events: Slice<kevent>): int32;`;
    const entry = `import { linux, kevent_ as poll } from "./native.ts";
        import type { kevent } from "libc";
        export function run(): void {
            if (!linux()) {
                const rows: kevent[] = [];
                poll(rows.slice(0));
            }
        }`;
    const named = [
        { name: "linux", id: "host", facts: { ...whole, runtime: "target.linux", reenters: false } },
        { name: "kevent_", id: "queue", facts: { ...whole, foreign: { module: "libc", name: "kevent" },
            inputs: [{ escapes: "no" }] } }
    ];
    const program = compile(entry, { native, named, linux: true });
    assert.equal(api.requestCount(program), 0);
    assert.equal(api.externalCount(program), 0);
});

test("an unused module signature retains the declaration ids of closed and open native classes", () => {
    const native = `export declare class Address<T extends Plain> implements ImplicitlyCopyable {}
        export declare class Calendar implements ImplicitlyCopyable {}
        export class Local {}
        export declare function inspect<T extends Plain>(p: Address<T>, when: Calendar, local: Local, n: int32): void;`;
    const named = [
        { name: "Address", id: "reader#ptr", facts: { runtime: "pointer.Pointer", category: "handle", identity: true,
            types: [{ takes: "any" }] } },
        { name: "Calendar", id: "reader#time", facts: { category: "handle", identity: true } },
        { name: "inspect", id: "reader#inspect", facts: { ...whole, foreign: { module: "clock", name: "inspect" },
            types: [{ takes: "any" }], inputs: [{}, {}, { escapes: "no" }, {}] } }
    ];
    const entry = 'import { inspect } from "./native.ts"; export function run(): void {}';
    const program = compile(entry, { native, named });
    assert.equal(api.externalCount(program), 0);
    assert.deepEqual(range(4).map(slot => range(3).map(field => api.requestClass(program, 0, slot, field)).join("/")),
        ["reader#ptr/pointer.Pointer/open", "reader#time//closed", "local//closed", "none/none/none"]);
});

test("module links expose checked declarations before demand and preserve identity on each application", () => {
    const native = `export declare function root(value: float64): float64;
        export declare function keep<T extends Plain>(value: T): T;`;
    const foreign = { module: "std.math", name: "sqrt" };
    const named = [
        { name: "root", id: "math#0", facts: { ...whole, foreign, inputs: [{}] } },
        { name: "keep", id: "math#1", facts: { ...whole, foreign: { ...foreign, name: "identity" },
            types: [{ takes: "any" }], inputs: [{ escapes: "no" }] } }
    ];
    const unused = 'import { root, keep } from "./native.ts"; export function run(): void {}';
    const calls = 'import { root, keep } from "./native.ts"; export function run(): void { keep<int32>(1); keep<float64>(1); }';
    for (const entry of [unused, calls]) {
        const program = compile(entry, { native, named });
        assert.equal(api.requestCount(program), 2);
        assert.deepEqual(range(2).map(i => range(5).map(j => api.moduleRequest(program, i, j)).join("/")),
            ["math#0/std.math/sqrt/root/fixed", "math#1/std.math/identity/keep/plain"]);
        assert.equal(api.externalCount(program), entry === unused ? 0 : 2);
        for (let i = 0; i < api.externalCount(program); i++) {
            assert.equal(api.externalLink(program, i), "math#1");
            assert.deepEqual(range(2).map(j => api.appliedModule(program, i, j)), ["std.math", "identity"]);
        }
    }
    const wrong = (change, issue) => compile(unused, { native,
        named: [{ ...named[0], facts: { ...named[0].facts, ...change } }, named[1]], refused: [issue] });
    for (const link of [{ module: "m" }, { name: "n" }, { ...foreign, name: "" }, { ...foreign, module: "" },
        { ...foreign, symbol: "f" }, { ...foreign, extra: "x" }]) wrong({ foreign: link }, "IN10");
    wrong({ foreign: { ...foreign, archive: "a", symbol: "f" } }, "EXTERNAL02");
    wrong({ runtime: "failure.host" }, "EXTERNAL02");
    const method = "export declare class A implements ImplicitlyCopyable { root(value: float64): float64; }";
    for (const link of [undefined, foreign]) {
        compile('import { A } from "./native.ts"; export function run(): void {}', { native: method, named: [
            { name: "A", id: "A", facts: { category: "handle", identity: true } },
            { name: "A.root", id: "f", facts: { ...whole, foreign: link, receiver: { escapes: "no" }, inputs: [{}] } }
        ], refused: link ? ["EXTERNAL02"] : [] });
    }
});

test("a foreign link preserves symbol, package archive key and count slots on the actual operation", () => {
    const native = "export declare function copy(input: Slice<uint8>, size: uint64, output: mut<Slice<uint8>>, capacity: uint64): uint32;";
    const entry = `import { copy } from "./native.ts";
export function use(): uint32 {
    const bytes: uint8[] = [1];
    let output: uint8[] = [0];
    return unsafe(() => copy(bytes, 1, output, 1));
}`;
    const foreign = { symbol: "copy_bytes", archive: "bytes" };
    const inputs = [{ escapes: "no", byteCount: 1 }, {}, { escapes: "no", writes: ["contents", "none"], byteCount: 3 }, {}];
    const facts = { ...whole, foreign, reenters: false, requires: { text: "Supply stable disjoint buffers of the exact size." }, inputs };
    const named = changes => [{ name: "copy", id: "direct", facts: { ...facts, ...changes } }];
    compile(entry, { native, named: named({ thread: "program" }) });
    const program = compile(entry, { native, named: named({}) });
    assert.deepEqual(range(2).map(i => api.foreignLink(program, i)), ["copy_bytes", "bytes"]);
    assert.deepEqual(range(4).map(i => api.countInput(program, i)), [1, null, 3, null]);
    const use = 'import { copy } from "./native.ts"; export function run(): void {}';
    const file = compile(entry, { native, named: named({ foreign: undefined }) });
    assert.deepEqual(range(4).map(i => api.countInput(file, i)), [1, null, 3, null]);
    assert.equal(api.foreignLink(file, 0), "");
    compile(use, { native, named: named({ foreign: undefined, requires: "nothing" }), refused: ["EXTERNAL02", "EXTERNAL02"] });
    compile(use, { native: native.replace("uint64", "uint32"), named: named({ foreign: undefined }), refused: ["EXTERNAL02"] });
    for (const changes of [{ runtime: "failure.host" },
        { fails: true }, { reenters: true }, { requires: "nothing" }, { thread: { input: 0 } }, { thread: undefined },
        ...[{}, { byteCount: 0 }, { byteCount: 2 }, { byteCount: 4 }].map(row => ({ inputs: [{ escapes: "no", ...row }, ...inputs.slice(1)] }))]) {
        compile(use, { native, named: named(changes), refused: ["EXTERNAL02"] });
    }
    for (const invalid of [native.replace("uint64", "uint32"), native.replace("uint8", "int8"), native.replace("uint32", "string")]) {
        compile(use, { native: invalid, named: named({}), refused: ["EXTERNAL02"] });
    }
    for (const change of [{ symbol: "copy bytes" }, { archive: "" }, { abi: "system" }, { archives: { linux: "../bad.a" } }, { archives: { macos: "/bad.a" } }]) {
        compile(use, { native, named: named({ foreign: { ...foreign, ...change } }), refused: ["IN10"] });
    }
    for (const byteCount of [-1, 1.5, 4294967296]) {
        compile(use, { native, named: named({ inputs: [{ escapes: "no", byteCount }, ...inputs.slice(1)] }), refused: ["IN10"] });
    }
});

test("a damaged installation stops outside application failure", () => {
    const native = "export declare function stop(message: string): never;";
    const entry = 'import { stop } from "./native.ts"; export function run(): never { return stop("invalid answer"); }';
    const facts = { ...whole, runtime: "failure.damaged", ends: false, reenters: false, inputs: [{ escapes: "no" }] };
    const named = [{ name: "stop", id: "damaged", facts }];
    const program = compile(entry, { native, named });
    assert.equal(api.runtimeRole(program, 0), "failure.damaged");
    assert.equal(api.externalEnds(program, 0), false);
    facts.fails = true;
    compile(entry, { native, named, refused: ["EXTERNAL02"] });
});

test("endpoint adoption and a lease projection admit a closed union of nominal payloads", () => {
    const native = `export declare class File {}
export declare class Socket {}
export declare class Token {}
type Payload = File | Socket | Token;
export declare class Endpoint implements ImplicitlyCopyable {}
export declare class Lease {}
export declare function adopt(file: owned<Payload>): Endpoint;
export declare function file(lease: Lease): borrow<Payload, lease>;`;
    const entry = 'import { Endpoint } from "./native.ts"; export function run(): void {}';
    const owner = { category: "owner", release: "platform" };
    const rules = {
        File: owner, Socket: owner, Token: owner,
        Endpoint: { category: "handle", identity: true, runtime: "io.endpoint" },
        adopt: { ...whole, runtime: "io.adopt", reenters: false, inputs: [{}] },
        Lease: { ...owner, runtime: "io.lease" },
        file: { ...whole, runtime: "io.file", fails: true, reenters: false, inputs: [{ escapes: "result" }] }
    };
    const named = Object.entries(rules).map(([name, facts]) => ({ name, id: name, facts }));
    compile(entry, { native, named });
    compile(entry, { native: native.replace(" | Token", " | int32"), named, refused: ["EXTERNAL02", "EXTERNAL02"] });
    compile(entry, { native: native.replace("File | Socket | Token", "File"), named });
    compile(entry, { native: native.replace("owned<Payload>", "Payload"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("borrow<Payload, lease>", "Payload"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("lease: Lease", "lease: File"), named, refused: ["EXTERNAL02"] });
    const members = native.slice(0, native.indexOf("export declare class Endpoint")) + `
        export declare class Endpoint implements ImplicitlyCopyable { constructor(file: owned<Payload>); }
        export declare class Lease { file(): borrow<Payload, this>; }`;
    const old = named.slice(0, 3).concat([
        { name: "Endpoint", id: "E", facts: rules.Endpoint },
        { name: "Endpoint.constructor", id: "a", facts: rules.adopt },
        { name: "Lease", id: "L", facts: rules.Lease },
        { name: "Lease.file", id: "b", facts: { ...rules.file, receiver: { escapes: "result" }, inputs: [] } }
    ]);
    compile(entry, { native: members, named: old, refused: ["EXTERNAL02", "EXTERNAL02"] });
});
