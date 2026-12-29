import { build } from "../../cases/current.mjs";
import { projectOf, readFileOfCases } from "../../cases/read.mjs";
import { addLaunch, freshJobTests, workerTests } from "./jobs.mjs";
import { addExecutor } from "./executor.mjs";
import { platformContracts } from "./platform-contracts.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { stateFacts } from "../../../bootstrap/statements.mjs";
import { suspensionTests } from "./suspension.mjs";
import { jobTests } from "./suspension.mjs";
import { compileClient, inlineDeclarations } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/externals.tsonic.ts", { roots: ["src/index.ts"] });
});

test("a clone of a described owner calls the declared operation", async () => {
    const rows = await readFileOfCases(new URL("../../cases/corpus/", import.meta.url), "modules/classes/interfaces");
    const example = rows.find(row => row.name === "modules/classes/interfaces:copied");
    const result = api.checkSource(build(api, projectOf(example.content)));
    assert.ok(result.assembly?.program, JSON.stringify(result.diagnostics));
    const links = range(api.externalCount(result.assembly?.program)).map(index =>
        api.externalLink(result.assembly?.program, index),
    );
    assert.equal(links.filter(link => link === "B.clone").length, 1);
});

const range = count => Array.from({ length: count }, (_, i) => i);
const whole = { fails: false, thread: "any", requires: "nothing" };

function compile(
    entry,
    {
        native,
        named,
        refused = [],
        reason = null,
        linux = null,
        extra = null,
        publicNative = false,
        executor = false,
        launch = false,
    },
) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    api.addModule(project, "app", "entry.ts", Buffer.from(entry));
    api.addModule(project, "app", "native.ts", Buffer.from(inlineDeclarations(native, named)));
    if (executor) {
        addExecutor(api, project);
    } else if (launch) {
        addLaunch(api, project);
    }
    api.addRoot(project, "app", "entry.ts");
    if (publicNative) {
        api.addRoot(project, "app", "native.ts");
    }
    if (extra !== null) {
        api.addModule(project, "app", "other.ts", Buffer.from(extra));
    }
    if (linux !== null) {
        api.wantedModules(project);
        api.activeModules(project, linux);
    }
    const result = api.checkSource(project);
    if (refused.length) {
        assert.equal(result.issue, null);
        assert.deepEqual(
            [...result.diagnostics].map(row => row.code),
            refused,
        );
        assert.equal(result.assembly, null);
        if (reason !== null) {
            assert.equal([...result.diagnostics][0].reason, reason);
        }
        return null;
    }
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.line, row.site.column]),
        [],
    );
    assert.ok(result.assembly?.program, JSON.stringify([result.issue, result.limit]));
    return result.assembly?.program;
}

test("a mutable slice lends elements on each exit while a list can be replaced", () => {
    function writes(type, fails, input, refused = []) {
        const native = `type Bytes = Slice<uint8>;\nexport declare function inspect(s: mut<${type}>): void;`;
        const named = [
            { name: "inspect", id: "inspect", facts: { ...whole, fails, inputs: [{ escapes: "no", ...input }] } },
        ];
        const entry =
            'import { inspect } from "./native.ts";\nexport function run(): void { let a: uint8[] = [1]; inspect(a); }';
        const program = compile(entry, { native, named, refused });
        if (program !== null) {
            return [api.inputWrites(program, false), api.inputWrites(program, true)];
        }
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
    const named = Object.entries(inputs).map(([name, inputs]) => ({
        id: "native#" + name,
        name,
        facts: { ...whole, inputs },
    }));
    const source = inlineDeclarations(native, named);
    const program = compile(entry, { native, named });
    return range(api.externalCount(program)).map(i => {
        const actuals = range(api.argumentCount(program, i))
            .map(slot => api.argumentText(program, i, slot))
            .join(", ");
        const inputs = range(api.inputCount(program, i))
            .map(slot => api.inputText(program, i, slot))
            .join(", ");
        const offset = source.indexOf("export declare function " + api.externalName(program, i));
        assert.equal(api.externalLink(program, i), "source:app/native.ts#" + offset);
        assert.equal(api.externalOwner(program, i), null);
        return (
            api.externalName(program, i) +
            "<" +
            actuals +
            ">(" +
            inputs +
            "): " +
            api.resultText(program, i) +
            (api.externalEnds(program, i) ? "" : ", never ends") +
            (api.valueCount(program, i) > 0 ? ", a value" : "")
        );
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
    assert.deepEqual(
        rowsOf(
            native,
            inputs,
            names +
                `
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 {
    const text = make<string>();
    const n = make<int32>() + make<int32>() + same(1);
    return n + size<int32>() + size<Point>() + same(new Point(n)).x;
}
`,
        ),
        [
            "make<string>(): string",
            "make<int32>(): int32",
            "same<int32>(int32): int32",
            "size<int32>(): int32",
            "size<Point>(): int32",
            "same<Point>(Point): Point",
        ],
    );
});

test("a generic function gives its types to the external operations that it calls", () => {
    assert.deepEqual(
        rowsOf(
            native,
            inputs,
            names +
                `
function wrap<T>(x: owned<T>): T { return same<T>(move(x)); }
function use(f: (n: int32) => int32): int32 { return f(1); }
function each<T>(): int32 { return use((n) => size<T>()) + use(plain); }
export function run(): int32 { const text = wrap("a"); return wrap(1) + each<string>() + same(2); }
`,
        ).sort(),
        [
            "plain<>(int32): int32, a value",
            "same<int32>(int32): int32",
            "same<string>(string): string",
            "size<string>(): int32",
        ],
    );
});

test("the contract of an application says whether it can end", () => {
    assert.deepEqual(rowsOf(native, inputs, names + "export function run(): int32 { make<never>(); }"), [
        "make<never>(): never, never ends",
    ]);
});

function proofs(program, name) {
    const type = api.closedType(program, name);
    return [api.canSend(program, type), api.canShare(program, type)];
}

const use = { name: "use", id: "lib#0", facts: { ...whole, reenters: false, inputs: [{ escapes: "no" }] } };
const holder = { name: "Holder", id: "lib#1", facts: { category: "owner", release: "platform" } };

test("promises apply to the class independently of native requests", () => {
    const native = "export declare function use<T extends Send>(x:T):void;";
    const program = compile(
        `import { use } from "./native";
        class A<T> implements Unsafe<Send> {} class B implements Unsafe<Sync> {}
        class C implements Send, Sync {}
        class D<K,V> implements Unsafe<Send, Sync<V>, Send<K>>, Unsafe<Sync, Sync<K>> {}
        export function run(a:A<int32>, b:B, c:C, d:D<int32,string>):void { use<A<int32>>(a); }`,
        { native, named: [use] },
    );
    const rows = [
        ["A<int32>", "", "absent"],
        ["B", "absent", ""],
        ["C", "absent", "absent"],
        ["D<int32, string>", "Sync(string)Send(int32)", "Sync(int32)"],
    ];
    for (const [name, send, share] of rows) {
        const type = api.closedType(program, name);
        assert.equal(api.classConditions(program, type, true), send);
        assert.equal(api.classConditions(program, type, false), share);
        assert.deepEqual(proofs(program, name), [name === "A<int32>" || name === "C", name === "B" || name === "C"]);
    }
});

test("a closed class publishes its stated proofs without a native use, never an unstated structural capability", () => {
    const program = compile(
        `class Both implements Send, Sync {}
class OnlySend implements Send {}
class OnlySync implements Unsafe<Sync> {}
class Derived {}
export function run(a: Both, b: OnlySend, c: OnlySync, d: Derived): void {}`,
        { native: "", named: [] },
    );
    assert.deepEqual(proofs(program, "Both"), [true, true]);
    assert.deepEqual(proofs(program, "OnlySend"), [true, false]);
    assert.deepEqual(proofs(program, "OnlySync"), [false, true]);
    assert.deepEqual(proofs(program, "Derived"), [false, false]);
});

test("a checked service publishes each stated capability through fields up to the trusted owner", () => {
    const program = compile(
        `class State implements Unsafe<Send>, Unsafe<Sync> {
            readonly data: UnsafeCell<int32>;
            constructor(value: int32) { this.data = enclose(value); }
        }
        class Wrapper {
            readonly state: State;
            constructor(state: owned<State>) { this.state = move(state); }
        }
        class Service implements Send, Sync {
            readonly wrapper: Wrapper;
            constructor(wrapper: owned<Wrapper>) { this.wrapper = move(wrapper); }
        }
        class Transfer<T extends Send> implements Send {
            readonly value: T;
            constructor(value: owned<T>) { this.value = move(value); }
        }
        class Payload {}
        class Unstated {}
        export function start(s: Service, t: Transfer<Payload>, u: Unstated): void {}`,
        { native: "", named: [] },
    );
    for (const name of ["Service", "Wrapper", "State"]) {
        assert.deepEqual(proofs(program, name), [true, true], name);
    }
    assert.deepEqual(proofs(program, "UnsafeCell<int32>"), [false, false]);
    assert.deepEqual(proofs(program, "Transfer<Payload>"), [true, false]);
    assert.deepEqual(proofs(program, "Payload"), [true, false]);
    assert.deepEqual(proofs(program, "Unstated"), [false, false]);
});

test("an external operation publishes the premises of exactly its declared bounds, including forwarded ones", () => {
    for (const [bound, expected] of [
        [" extends Send", [true, false]],
        [" extends Sync", [false, true]],
        [" extends Send & Sync", [true, true]],
        ["", [false, false]],
    ]) {
        const native = `export declare function use<T${bound}>(x: T): void;`;
        const program = compile(
            `import { use } from "./native.js";
class P {}
function pass<T${bound}>(x: T): void { use<T>(x); }
export function run(x: P[]): void { pass<P[]>(x); }`,
            { native, named: [use] },
        );
        assert.deepEqual(proofs(program, "P[]"), expected, bound);
        assert.deepEqual(proofs(program, "P"), expected, bound);
        assert.equal(api.instanceCount(program), 2);
    }
});

test("native proofs follow closed fields and each premise of a trusted conditional promise", () => {
    const native = "export declare function use<T extends Send>(x: T): void;";
    const program = compile(
        `import { use } from "./native";
class Data {}
class Local implements ThreadBound {}
class Lock<T> implements Unsafe<Sync, Send<T>> {
    readonly data: UnsafeCell<T>;
    constructor(value: owned<T>) { this.data = enclose(move(value)); }
}
class Shared<T> implements Unsafe<Send, Sync<T>> {}
class Signals<T> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}
export function run(s: Shared<Signals<Lock<Data>>>, unused: Lock<Local>): void {
    use<Shared<Signals<Lock<Data>>>>(s);
}`,
        { native, named: [use] },
    );
    assert.deepEqual(proofs(program, "Shared<Signals<Lock<Data>>>"), [true, false]);
    assert.deepEqual(proofs(program, "Signals<Lock<Data>>"), [false, true]);
    assert.deepEqual(proofs(program, "Lock<Data>"), [false, true]);
    assert.deepEqual(proofs(program, "Data"), [true, false]);
    assert.deepEqual(proofs(program, "UnsafeCell<Data>"), [false, false]);
    assert.deepEqual(proofs(program, "Lock<Local>"), [false, false]);
    assert.deepEqual(proofs(program, "Local"), [false, false]);
});

test("a Send closure publishes each capture and the exact conditional premises without a native type argument", () => {
    const program = compile(
        `class Data {}
class Other {}
class Local implements ThreadBound {}
class Lock<T> implements Unsafe<Sync, Send<T>> {
    readonly data: UnsafeCell<T>;
    constructor(value: owned<T>) { this.data = enclose(move(value)); }
}
class Shared<T> implements Unsafe<Send, Sync<T>> {
    readonly item: T;
    constructor(item: owned<T>) { this.item = move(item); }
}
function see<T>(value: T): void {}
export function make(s: owned<Shared<Lock<Data>>>, second: owned<Other>, unused: Lock<Local>): once<() => void> & Send {
    return move((): void => { see(s); see(second); });
}`,
        { native: "", named: [] },
    );
    assert.deepEqual(proofs(program, "Shared<Lock<Data>>"), [true, false]);
    assert.deepEqual(proofs(program, "Lock<Data>"), [false, true]);
    assert.deepEqual(proofs(program, "Data"), [true, false]);
    assert.deepEqual(proofs(program, "Other"), [true, false]);
    assert.deepEqual(proofs(program, "UnsafeCell<Data>"), [false, false]);
    assert.deepEqual(proofs(program, "Lock<Local>"), [false, false]);
    assert.deepEqual(proofs(program, "Local"), [false, false]);
});

test("a shared callable publishes Sync for its environment but an ordinary capture publishes neither bound", () => {
    const program = compile(
        `class Visible {}
class Private {}
function see<T>(value: T): void {}
export function shared(value: owned<Visible>): (() => void) & Sync {
    return move((): void => { see(value); });
}
export function local(value: owned<Private>): () => void {
    return move((): void => { see(value); });
}`,
        { native: "", named: [] },
    );
    assert.deepEqual(proofs(program, "Visible"), [false, true]);
    assert.deepEqual(proofs(program, "Private"), [false, false]);
});

test("the closure of a native class bound terminates on recursive fields and skips empty arrays", () => {
    const native = "export declare class Holder<T extends Sync> { private items: T[]; }";
    const program = compile(
        `import { Holder } from "./native";
class Item {}
class Empty {}
class Chain {
    next: Chain[];
    rest: { item: Item | null; absent: Empty[0] };
    constructor(next: owned<Chain[]>, rest: owned<{ item: Item | null; absent: Empty[0] }>) {
        this.next = move(next);
        this.rest = move(rest);
    }
}
export function run(h: Holder<Chain>): void {}`,
        { native, named: [holder] },
    );
    assert.deepEqual(proofs(program, "Chain"), [false, true]);
    assert.deepEqual(proofs(program, "Chain[]"), [false, true]);
    assert.deepEqual(proofs(program, "Item"), [false, true]);
    assert.deepEqual(proofs(program, "Empty"), [false, false]);
});

test("native class bounds use the declared position, also in a signature without a call", () => {
    const native =
        "export declare class Holder<A, B extends Send, C extends Sync, D extends Send & Sync> { private a: A[]; private b: B[]; private c: C[]; private d: D[]; }";
    const program = compile(
        `import { Holder } from "./native.js";
class P {} class Q {} class R {} class S {}
export function run(h: Holder<P, Q, R, S>): void {}`,
        { native, named: [holder] },
    );
    assert.deepEqual(proofs(program, "P"), [false, false]);
    assert.deepEqual(proofs(program, "Q"), [true, false]);
    assert.deepEqual(proofs(program, "R"), [false, true]);
    assert.deepEqual(proofs(program, "S"), [true, true]);
    assert.equal(api.instanceCount(program), 1);
});

test("method checks still decide which native applications have a proof", () => {
    const changing = "class A { m(this: mut<A>, k: () => void): void { k(); } }";
    for (const cap of ["Sync", "Send"]) {
        const native = `export declare function use<T extends ${cap}>(x: T): void;`;
        const options = { native, named: [use] };
        const program = compile(
            `import { use } from "./native.js"; ${changing}
export function run(a: A): void { use<A>(a); }`,
            options,
        );
        assert.deepEqual(proofs(program, "A"), [cap === "Send", cap === "Sync"]);
    }
    const native = "export declare function use<T extends Send>(x: T): void; export declare function local(): void;";
    const local = { name: "local", id: "lib#2", facts: { ...whole, thread: "program", reenters: false, inputs: [] } };
    compile(
        `import { use, local } from "./native.js";
class A { @drop end(this: mut<A>): void { local(); } }
export function run(a: A): void { use<A>(a); }`,
        { native, named: [use, local], refused: ["SEND01"] },
    );
});

test("implicit numeric facts, uncalled operations and source bounds do not request native proofs", () => {
    const native =
        "export declare function use<T extends int32 | float64>(x: T): void; export declare function other<T extends Sync>(x: T): void;";
    const other = { ...use, name: "other", id: "lib#3" };
    const program = compile(
        `import { use, other } from "./native.js";
class P {} interface R { get(): P; }
function check<T extends Send>(v: T): void {}
function skipped(p: P): void { other<P>(p); }
export function run(x: int32, r: R): void { use<int32>(x); check<int32>(x); }`,
        { native, named: [use, other] },
    );
    assert.deepEqual(proofs(program, "P"), [false, false]);
    assert.deepEqual(proofs(program, "int32"), [false, false]);
});

test("an unselected overload cannot supply a native proof", () => {
    const native = `export declare function choose<T extends Send>(x: T, flag: boolean): void;
export declare function choose<T extends Sync>(x: T, n: int32): void;`;
    const named = ["boolean", "int32"].map((type, i) => ({
        name: `choose(T, ${type})`,
        id: "choice" + i,
        facts: { ...whole, reenters: false, inputs: [{ escapes: "no" }, { escapes: "no" }] },
    }));
    const program = compile(
        `import { choose } from "./native.js";
class Item {}
export function run(item: Item): void { choose<Item>(item, 1); }`,
        { native, named },
    );
    assert.deepEqual(proofs(program, "Item"), [false, true]);
});

test("selection reads an empty body and a scalar return without requiring unused layouts", () => {
    for (const source of [
        "export function read(): void {}",
        "export function add(a: int32, b: int32): int32 { return a + b; }",
    ]) {
        assert.equal(api.selectedBody(compile(source, { native: "", named: [] })), true);
    }
});

test("type contents keep field positions and method requirement identities", () => {
    const method = "interface Calc { apply(n: int32): int32; } export function run(x: Calc): void {}";
    const field =
        "class Box { fn: (n: int32) => int32; constructor(fn: owned<(n: int32) => int32>) { this.fn = move(fn); } }" +
        " export function run(x: Box): void {}";
    assert.equal(api.signaturePath(compile(method, { native: "", named: [] }), true), true);
    assert.equal(api.signaturePath(compile(field, { native: "", named: [] }), false), true);
});

test("an unknown callable or interface can fail on end even inside an owned part", () => {
    const cases = [
        "export function run(x: owned<() => void>): void {}",
        "interface Shape { area(): int32; } export function run(x: owned<Shape>): void {}",
        "class Box { fn: () => void; constructor(fn: owned<() => void>) { this.fn = move(fn); } } export function run(x: owned<Box>): void {}",
    ];
    for (const source of cases) {
        assert.equal(api.fallibleInput(compile(source, { native: "", named: [] })), true, source);
    }
    assert.equal(
        api.fallibleInput(compile("export function run(x: owned<int32>): void {}", { native: "", named: [] })),
        false,
    );
});

test("active constant type selects the text component of a union", () => {
    const program = compile('const c: string | int32 = "x"; export function read(): string | int32 { return c; }', {
        native: "",
        named: [],
    });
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
    for (const [facts, expected] of [
        [{ failsclose: false }, [false, true, false]],
        [{ failslater: false }, [false, false, true]],
    ]) {
        const named = [{ id: "tick", name: "tick", facts: { ...whole, ...facts } }];
        const program = compile(
            'import { tick } from "./native"; export function start(): Task<void> { return tick(); }',
            { native, named },
        );
        assert.deepEqual(
            [api.entryFailure(program), api.executionFailure(program), api.closeFailure(program)],
            expected,
        );
    }
});

test("value equality needs a fact on the same external type and never supplies identity", () => {
    const native = "export declare class A implements Copy {} export declare class B implements Copy {}";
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
        ["export declare class A implements Copy {}", { category: "handle" }],
        ["export declare class A {}", { category: "owner", release: "platform" }],
    ]) {
        const describe = equality => [{ id: "A", name: "A", facts: { ...facts, equality } }];
        compile(use, { native: declaration, named: describe(false) });
        compile(use, { native: declaration, named: describe(true), refused: ["EXTERNAL02"] });
    }
});

test("a foreign call needs the body of each actual operation, including forwarded void calls", () => {
    const native = `export declare function start<T extends Send>(work: owned<() => T>): Task<T>;
export declare function local(): void;`;
    const start = {
        id: "start",
        name: "start",
        facts: {
            ...whole,
            fails: true,
            failslater: true,
            failsclose: true,
            reenters: false,
            types: [{ takes: "any" }],
            inputs: [{ keeps: true, accepts: "native", calls: ["during", "later", "foreign"] }],
        },
    };
    const named = [start, { id: "local", name: "local", facts: { ...whole, reenters: false, thread: "program" } }];
    const source = `import { start, local } from "./native.js";
function safe(): void {}
function tied(): void { local(); }
function forward<T extends Send>(op: owned<() => T>): Task<T> { return start(move(op)); }
`;
    compile(source + "export function run(): Task<void> { return forward(safe); }", { native, named });
    compile(source + "export function run(): Task<int32> { return forward((): int32 => 7); }", { native, named });
    compile(
        source +
            `export function run(b: boolean): Task<void> {
        if (b) return forward(safe);
        return forward(tied);
    }`,
        { native, named, refused: ["SEND01"], reason: "The thread restriction comes from local." },
    );
    compile(source + "export function run(op: owned<() => void>): Task<void> { return forward(move(op)); }", {
        native,
        named,
        refused: ["SEND01"],
    });
    const repeated = {
        ...start,
        facts: {
            ...start.facts,
            inputs: [{ keeps: true, accepts: "native", calls: ["during", "repeated", "foreign"] }],
        },
    };
    compile(
        'import { start } from "./native.js"; export function run(): Task<void> { return start((): void => {}); }',
        { native, named: [repeated, named[1]], refused: ["LINK10"] },
    );
});

test("a native callback result loses only the loan positions absent from its closed owner", () => {
    const native = `export declare class Handle<T> { private items: T[]; }
export declare function spawn<T extends Send>(work: owned<() => T>): origins<Handle<T>, work>;`;
    const named = [
        { name: "Handle", id: "holder", facts: { category: "owner", release: "platform" } },
        {
            name: "spawn",
            id: "spawn",
            facts: {
                ...whole,
                fails: true,
                reenters: true,
                types: [{ takes: "any" }],
                inputs: [{ keeps: true, accepts: "native", calls: ["during", "later", "foreign"], escapes: "result" }],
            },
        },
    ];
    const entry = `import { spawn } from "./native.ts";
export function run(pid: int32): void {
    spawn(move((): int32 => pid));
    spawn(move((): boolean => pid === 0));
    spawn(move((): int32 => pid));
}`;
    const program = compile(entry, { native, named });
    const results = range(api.externalCount(program))
        .filter(i => api.externalName(program, i) === "spawn")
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
    check(
        entry.replace("=> pid", "=> { const task = tick(); return pid; }") + " async function tick(): Task<void> {}",
        true,
    );
});

test("closed native calls keep stated requires independent of the residual condition", () => {
    for (const [clause, stated, residual] of [
        ["", false, "Check the native preconditions"],
        [', requires: "nothing"', true, null],
        [', requires: { text: "Keep the owner alive." }', true, "Keep the owner alive."],
    ]) {
        const call = residual === null ? "fetchValue<int32>()" : "unsafe(() => fetchValue<int32>())";
        const program = compile(
            `attr(native({ thread: "any", fails: false, reenters: false${clause} }));
            declare function fetchValue<T>(): T;
            export function use(): int32 { return ${call}; }`,
            { native: "", named: [] },
        );
        assert.equal(api.externalCount(program), 1);
        assert.equal(api.statedRequires(program, 0), stated);
        assert.equal(api.residualCondition(program, 0), residual);
    }
});

test("program thread requirements reach callers through calls and cleanup independently of executor loans", () => {
    const native = "export declare function get(): int32;";
    for (const thread of ["any", "program"]) {
        const named = [{ name: "get", facts: { ...whole, thread, reenters: false } }];
        for (const entry of [
            "function inner(): int32 { return get(); } export function read(): int32 { return inner(); }",
            "class File { @drop close(this: mut<File>): void { get(); } } export function read(): void { const f = new File(); }",
        ]) {
            const program = compile('import { get } from "./native.ts"; ' + entry, { native, named });
            assert.equal(api.needsProgramThread(program), thread === "program", entry);
            assert.equal(api.needsExecutor(program), false);
        }
    }
    const loan = compile('import { get } from "./native.ts"; export function read(): int32 { return get(); }', {
        native,
        named: [{ name: "get", facts: { ...whole, executor: "caller", reenters: false } }],
        executor: true,
    });
    assert.equal(api.needsExecutor(loan), true);
    assert.equal(api.needsProgramThread(loan), false);
});

test("a library query asks for the caller executor through its declaration", () => {
    const facts = { ...whole, thread: "program", executor: "caller", reenters: false, fails: true };
    const entry = 'import { elapsed } from "./native.ts"; export function read(): int64 { return elapsed(); }';
    const native = "export declare function elapsed(): int64;";
    const named = [{ name: "elapsed", facts }];
    const program = compile(entry, { native, named, executor: true });
    const query = range(api.externalCount(program)).find(i => api.externalName(program, i) === "elapsed");
    assert.notEqual(query, undefined);
    assert.equal(api.runtimeRole(program, query), null);
    assert.equal(api.needsExecutor(program), true);
    assert.equal(api.startsTask(program), false);
});

test("unfilled storage requires a Plain element and a caller obligation", () => {
    const native = "export declare function buffer<T extends Plain>(size: uint32): T[];";
    const entry = 'import { buffer } from "./native.ts"; export function run(): void {}';
    const facts = {
        ...whole,
        runtime: "memory.list",
        reenters: false,
        fails: true,
        requires: { text: "Initialize all elements before use." },
        types: [{ takes: "any" }],
        inputs: [{}],
    };
    const named = row => [{ name: "buffer", id: "allocate", facts: row }];
    compile(entry, { native, named: named(facts) });
    compile(entry, { native, named: named({ ...facts, requires: "nothing" }), refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace(" extends Plain", ""), named: named(facts), refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("T[]", "int32[]"), named: named(facts), refused: ["EXTERNAL02"] });
});

test("no calls through a result covers hidden places without excusing an input", () => {
    const native = "export declare function keep<T>(create: owned<() => T>): T[];";
    const entry = `import { keep } from "./native.ts";
class Listener { readonly call: origins<(f: owned<() => void>) => void, callback>; constructor(callback: owned<(f: owned<() => void>) => void>) { this.call = move(callback); } }
class History { listener: Listener[] | null; constructor() { this.listener = null; } }
class Timeline { readonly history: History[]; constructor() { this.history = [new History()]; } }
function create(): Timeline { return new Timeline(); }
export function use(): void { const owner = keep<Timeline>(create); }`;
    const facts = {
        ...whole,
        thread: "program",
        fails: true,
        reenters: true,
        types: [{ takes: "any" }],
        inputs: [{ calls: ["during"], accepts: "passes", keeps: false, escapes: "result" }],
    };
    const named = row => [{ name: "keep", id: "hold", facts: row }];
    const quiet = { ...facts, callsThroughResult: "none" };
    compile(entry, { native, named: named(facts), refused: ["LINK10"] });
    compile(entry, { native, named: named(quiet) });
    compile(entry, { native, named: named({ ...quiet, inputs: [{ escapes: "result" }] }), refused: ["LINK10"] });
    compile(entry, { native, named: named({ ...quiet, runtime: "loop.slot" }), refused: ["ATTR03"] });
    compile(entry, { native, named: named({ ...quiet, callsThroughResult: "later" }), refused: ["ATTR03"] });
});

for (const runtime of ["process.slot", "thread.slot"]) {
    test(`ordinary storage consumes its factory on this caller without ${runtime}`, () => {
        const processWide = runtime === "process.slot";
        const bound = processWide ? " extends Send & Sync" : "";
        const native = `export declare function keep<T${bound}>(make: owned<() => T>): T;`;
        const entry = `import { keep } from "./native.ts";
class State${processWide ? "" : " implements ThreadBound"} { readonly index: int32; constructor() { this.index = 1; } }
function make(): State { return new State(); }
export function run(): int32 { const owner = keep<State>(make); return owner.index; }`;
        const facts = {
            ...whole,
            fails: true,
            reenters: true,
            types: [{ takes: "any" }],
            callsThroughResult: "none",
            inputs: [{ calls: ["during"], accepts: "passes", keeps: false, escapes: "result" }],
        };
        const named = changes => [{ name: "keep", id: runtime, facts: { ...facts, ...changes } }];
        const program = compile(entry, { native, named: named({}) });
        assert.equal(api.runtimeRole(program, 0), null);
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
        compile(entry, { native, named: named({ runtime }), refused: ["ATTR03"] });
    });
}

test("a no-call promise conflicts with positive result calls", () => {
    const native = "export declare function subscribe(): (listener: owned<() => void>) => void;";
    const entry = 'import { subscribe } from "./native.ts"; export function use(): void { subscribe(); }';
    const facts = { ...whole, callsThroughResult: "none" };
    const named = row => [{ name: "subscribe", id: "outer", facts: row }];
    compile(entry, { native, named: named(facts) });
    compile(entry, {
        native,
        named: named({ ...facts, result: [{ calls: ["during"], accepts: "native" }] }),
        refused: ["EXTERNAL02"],
    });
});

suspensionTests(compile, () => api, whole);
jobTests(compile, () => api, whole);
freshJobTests(compile, () => api, whole);
workerTests(compile, whole);

test("the target query is a typed imported operation and never a reserved identifier", () => {
    const entry = 'import { choose } from "./native.ts"; export function read(): boolean { return choose(); }';
    const native = "export declare function choose(): boolean;";
    const facts = { ...whole, runtime: "target.linux", reenters: false };
    const named = [{ name: "choose", id: "system", facts }];
    assert.equal(api.runtimeRole(compile(entry, { native, named }), 0), "target.linux");
    compile(entry, { native: native.replace("boolean", "int32"), named, refused: ["EXTERNAL02"] });
});

test("the pointer cast changes only the Plain element on the same address type", () => {
    const native = `export declare class Address<T extends Plain> implements Copy {
        cast<U extends Plain>(): Address<U>;
        read(): T;
    }`;
    const operation = { ...whole, reenters: false, receiver: {}, inputs: [] };
    const named = [
        {
            name: "Address",
            id: "p",
            facts: {
                runtime: "pointer.Pointer",
                category: "handle",
                identity: true,
                types: [{ takes: "any", storage: "absent" }],
            },
        },
        { name: "Address.cast", id: "c", facts: { ...operation, runtime: "pointer.cast", types: [{ takes: "any" }] } },
        {
            name: "Address.read",
            id: "r",
            facts: { ...operation, runtime: "pointer.read", requires: { text: "Read a live aligned element." } },
        },
    ];
    const entry = 'import { Address } from "./native.ts"; ';
    const run =
        entry +
        "export function run(p: Address<uint32> | null): Address<uint8> | null { return p === null ? null : p.cast<uint8>(); }";
    compile(run, { native, named });
    compile(entry + "export function run(p: Address<uint32>): void { p.cast<string>(); }", {
        native,
        named,
        refused: ["BOUND01"],
    });
    const access =
        entry + "export function run(p: Address<uint32>): uint8 { const q = p.cast<uint8>(); return q.read(); }";
    compile(access, { native, named, refused: ["UNSAFE01"] });
    compile(access.replace("q.read()", "unsafe(() => q.read())"), { native, named });
    for (const wrong of [
        "cast<U extends Plain>(): Address<T>",
        "cast<U extends Plain>(): U",
        "cast<U extends Plain>(n: int32): Address<U>",
        "cast<U extends Plain>(): Address<U> | null",
    ]) {
        compile(entry + "export function run(): void {}", {
            native: native.replace("cast<U extends Plain>(): Address<U>", wrong),
            named,
            refused: ["EXTERNAL02"],
        });
    }
    for (const bad of [{ thread: "program" }, { fails: true }, { reenters: true }, { requires: { text: "Extra." } }]) {
        compile(entry + "export function run(): void {}", {
            native,
            named: named.map(row => (row.id === "c" ? { ...row, facts: { ...row.facts, ...bad } } : row)),
            refused: ["EXTERNAL02"],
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
        api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
        api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
        api.addModule(project, "app", "entry.ts", Buffer.from(entry));
        api.addRoot(project, "app", "entry.ts");
        const text =
            "export declare class Address<T extends Plain> implements Copy { cast<U extends Plain>(): Address<U>; }";
        const types = [{ takes: "any" }];
        api.addModule(
            project,
            "app",
            "native.ts",
            Buffer.from(
                inlineDeclarations(text, [
                    {
                        name: "Address",
                        id: "p",
                        facts: {
                            runtime: "pointer.Pointer",
                            category: "handle",
                            identity: true,
                            types: [{ takes: "any", storage: "absent" }],
                        },
                    },
                    {
                        name: "Address.cast",
                        id: "c",
                        facts: { ...whole, reenters: false, runtime: "pointer.cast", types, receiver: {}, inputs: [] },
                    },
                ]),
            ),
        );
        api.mapModule(project, "app", "sys", "system", "m");
        api.describeModule(project, "system", "m", "sys", "1");
        api.referSource(project, "Local", "app", "native.ts", "Address");
        api.declareType(project, "r", "Record", "sockaddr", "export declare class Record implements Copy, Plain");
        api.stateFact(project, "r", "whole", 0, "category", "value");
        api.declareMember(project, "r.family", "family", "family: uint16;");
        for (const [id, type] of [
            ["loan", "Record"],
            ["raw", "Local<Record>"],
        ]) {
            api.declareItem(project, id, "bind", "bind", "export declare function bind(value: " + type + "): void;");
            stateFacts(api, project, id, {
                ...whole,
                reenters: false,
                requires: { text: "Supply a live record." },
                inputs: [{ escapes: "no" }],
            });
        }
        const result = api.checkSource(project);
        assert.equal(result.issue, null);
        return result;
    }
    for (const arg of ["r", "p.cast<Record>()"]) {
        const accepted = choose("unsafe(() => bind(" + arg + "))");
        assert.ok(accepted.assembly?.program, JSON.stringify(accepted.diagnostics));
        assert.deepEqual(
            choose("bind(" + arg + ")").diagnostics.map(row => row.code),
            ["UNSAFE01"],
        );
    }
    assert.deepEqual(
        choose("unsafe(() => bind(p))").diagnostics.map(row => row.code),
        ["CALL03"],
    );
});

test("machine pointer members bind the receiver element and require the caller proof", () => {
    const native = `export declare class Address<T extends Plain> implements Copy {
        read(): T;
        write(value: T): void;
        offset(distance: int64): Address<T>;
    }`;
    const entry = 'import { Address } from "./native.ts"; export function run(): void {}';
    const operation = {
        ...whole,
        reenters: false,
        requires: { text: "Use a live aligned address within the block." },
        receiver: {},
    };
    const named = [
        {
            name: "Address",
            id: "p",
            facts: {
                runtime: "pointer.Pointer",
                category: "handle",
                identity: true,
                types: [{ takes: "any", storage: "absent" }],
            },
        },
        ...["read", "write", "offset"].map(name => ({
            name: "Address." + name,
            id: name,
            facts: {
                ...operation,
                runtime: "pointer." + name,
                inputs: name === "read" ? [] : name === "write" ? [{ escapes: "no" }] : [{}],
            },
        })),
    ];
    compile(entry, { native, named });
    compile(entry, { native: native.replace("read(): T", "read(): int32"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("int64", "uint32"), named, refused: ["EXTERNAL02"] });
    named[1].facts.requires = "nothing";
    compile(entry, { native, named, refused: ["EXTERNAL02"] });
});

test("the address of a slice keeps the checked read or mutable mode and needs unsafe", () => {
    const native = `export declare class Address<T extends Plain> implements Copy {}
        export declare function first<T extends Plain>(data: Slice<T>): Address<T>;`;
    const entry = `import { first } from "./native.ts";
        export function run(data: Slice<uint8>): void {
            const ptr = unsafe(() => first<uint8>(data));
        }`;
    const types = [{ takes: "any" }];
    const named = [
        {
            name: "Address",
            id: "p",
            facts: {
                runtime: "pointer.Pointer",
                category: "handle",
                identity: true,
                types: [{ takes: "any", storage: "absent" }],
            },
        },
        {
            name: "first",
            id: "a",
            facts: {
                ...whole,
                types,
                runtime: "pointer.address",
                reenters: false,
                requires: { text: "Preserve lifetime, stability, bounds and access." },
                inputs: [{ escapes: "no" }],
            },
        },
    ];
    compile(entry, { native, named });
    compile(entry.replace("unsafe(() => first<uint8>(data))", "first<uint8>(data)"), {
        native,
        named,
        refused: ["UNSAFE01"],
    });
    const unused = 'import { first } from "./native.ts"; export function run(): void {}';
    compile(unused, { native: native.replace("Slice<T>", "owned<Slice<T>>"), named, refused: ["SIG11"] });
    compile(unused, { native: native.replace("Slice<T>", "Slice<uint8>"), named, refused: ["EXTERNAL02"] });
    const writable = native.replace("Slice<T>", "mut<Slice<T>>");
    named[1].facts.inputs[0].writes = ["none", "none"];
    compile(entry, { native: writable, named, refused: ["ACCESS01"] });
    const changed = entry.replace("data: Slice<uint8>", "data: mut<Slice<uint8>>");
    compile(changed, { native: writable, named });
    compile(changed.replace("unsafe(() => first<uint8>(data))", "first<uint8>(data)"), {
        native: writable,
        named,
        refused: ["UNSAFE01"],
    });
    named[1].facts.requires = "nothing";
    compile(unused, { native: writable, named, refused: ["EXTERNAL02"] });
});

test("one GPU launch uses the checked position and the same grid", () => {
    const native = `export declare class Stream implements Copy {}
export class Axes implements Plain, Copy {
    readonly x: uint32; readonly y: uint32; readonly z: uint32;
    constructor(n: uint32) { this.x = n; this.y = n; this.z = n; }
}
export class Size implements Plain, Copy {
    readonly groups: Axes; readonly threads: Axes;
    constructor(d: Axes) { this.groups = d; this.threads = d; }
}
export declare class Wave implements Copy {
    readonly lane: uint32; readonly size: uint32; readonly index: uint32;
}
export declare class Position implements Copy {
    readonly index: uint32; readonly global: Axes; readonly group: Axes;
    readonly thread: Axes; readonly grid: Size; readonly wave: Wave;
}
export declare function enqueue(q: Stream, g: Size, kernel: (at: Position) => void): void;`;
    const entry = 'import { enqueue } from "./native.ts"; export function run(): void {}';
    const named = Object.entries({
        Stream: { category: "handle", identity: true },
        Wave: { category: "value", device: true, deviceFeature: "waves" },
        Position: { category: "value", device: true, runtime: "gpu.at" },
        "Position.group": { deviceRole: "uniform" },
        "Position.grid": { deviceRole: "uniform" },
        "Wave.size": { deviceRole: "uniform" },
        enqueue: {
            ...whole,
            runtime: "gpu.launch",
            thread: "program",
            fails: true,
            reenters: false,
            inputs: [{}, {}, { escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }],
        },
    }).map(([name, facts]) => ({ name, id: name, facts }));
    compile(entry, { native, named });
    compile(entry, { native: native.replace("g: Size", "g: Axes"), named, refused: ["EXTERNAL02"] });
    compile(entry, { native: native.replace("lane: uint32", "lane: int32"), named, refused: ["EXTERNAL02"] });
});

platformContracts(() => api, compile, whole, range, use);
