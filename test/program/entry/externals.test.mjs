import assert from "node:assert/strict";
import { before, test } from "node:test";
import { nameAll } from "../../../bootstrap/statements.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/entry/externals.tsonic.ts", { roots: ["src/index.ts"] }); });

const range = count => Array.from({ length: count }, (_, i) => i);
const whole = { fails: false, thread: "any", requires: "nothing" };

function compile(entry, { native, named, refused = [] }) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(entry));
    api.addModule(project, "app", "native.ts", Buffer.from(native));
    nameAll(api, project, { instance: "app", module: "native.ts" }, native, named);
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    if (refused.length) {
        assert.deepEqual([...result.diagnostics].map(row => row.code), refused);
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
