import { addExecutor, addFrame } from "./executor.mjs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { before, test } from "node:test";
import { compileClient, inlineDeclarations } from "../build.mjs";
import { traversalTests } from "./traversals.mjs";
import { endTests } from "./ends.mjs";
import { failureTests } from "./failures.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/queries.tsonic.ts", {
        roots: ["src/index.ts", "test/program/bodies/read.tsonic.ts"],
    });
});

test("the four name styles share word boundaries and keep leading underscores", () => {
    for (const [source, ...expected] of [
        ["HTTPServer", "HttpServer", "httpServer", "http_server", "HTTP_SERVER"],
        ["userID", "UserId", "userId", "user_id", "USER_ID"],
        ["utf8Text", "Utf8Text", "utf8Text", "utf8_text", "UTF8_TEXT"],
        ["BTreeMap", "BTreeMap", "bTreeMap", "btree_map", "BTREE_MAP"],
        ["B_TreeMap", "BTreeMap", "bTreeMap", "b_tree_map", "B_TREE_MAP"],
        ["__the--URL.index_2", "__TheUrlIndex2", "__theUrlIndex2", "__the_url_index_2", "__THE_URL_INDEX_2"],
        ["__a__b_", "__AB", "__aB", "__a_b", "__A_B"],
        ["π_𐐀_name", "π𐐀Name", "π𐐀Name", "π_𐐀_name", "π_𐐀_NAME"],
        ["_", "_", "_", "_", "_"],
        ["", "", "", "", ""],
    ]) {
        assert.deepEqual([...api.nameStyles(source)], expected, source);
    }
});

function compile(
    files,
    roots = ["entry.ts"],
    forms = {},
    named = {},
    { instances = 1000, application = false, executor = false, frame = executor } = {},
) {
    const project = api.createProject(application);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, instances);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    for (const [path, text] of Object.entries(files)) {
        api.addModule(project, "app", path, Buffer.from(named[path] ? inlineDeclarations(text, named[path]) : text));
        api.nameModule(project, path.replace(".t.ts", ".ts"), path, path);
    }
    for (const [path, text] of Object.entries(forms)) {
        api.addForm(project, "app", path, Buffer.from(text));
        api.nameModule(project, path, path, path);
    }
    if (executor) {
        addExecutor(api, project);
    }
    if (frame) {
        addFrame(api, project);
    }
    for (const path of roots) {
        api.addRoot(project, "app", path);
    }
    const result = api.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.line, row.site.column]),
        [],
    );
    assert.ok(result.assembly, result.limit?.dimension ?? result.issue);
    return result.assembly;
}

const range = count => Array.from({ length: count }, (_, i) => i);
// Every type of a slot has an answer, and only what has a copy is copied.
function agrees(assembly) {
    const program = assembly.program;
    const without = new Set();
    for (const type of api.slotTypes(program)) {
        try {
            api.copies(program, type);
        } catch {
            without.add(api.typeText(program, type));
        }
    }
    assert.deepEqual([...without], []);
    assert.equal(api.consistent(program), true);
    assert.deepEqual([...new Set(api.idleRows(program))], [0]);
    assert.ok(api.verifyAgain(assembly) > 0);
}
const names = program =>
    range(api.instanceCount(program))
        .map(i => api.instanceText(program, i))
        .sort();
// The closed types by their text.
const types = program =>
    new Map(
        range(api.typeCount(program))
            .filter(i => !api.typeOpen(program, i))
            .map(i => [api.typeText(program, i), i]),
    );

test("a mutable location follows the selected entry and its actual without inventing a write", async () => {
    const source = await readFile("test/cases/corpus/unions/type-tests/entry-mutable-location.ts", "utf8");
    const assembly = compile({ "entry.ts": source });
    const entries = [...api.programEntries(assembly.program)].map(row => row.name);
    const caller = entries.indexOf("f");
    const callee = entries.indexOf("change");
    for (const ids of [[caller], [caller, callee], [callee, caller]]) {
        const selected = ids.length === 1 ? api.reachOf(assembly, caller) : api.reachBoth(assembly, ...ids);
        for (const [name, local] of [
            ["change", "value"],
            ["f", "state"],
        ]) {
            const body = api.textBody(selected, name, null);
            const { storage } = body.bindings.find(binding => binding.name === local);
            assert.equal(storage.addressRequired, ids.includes(callee), local);
            assert.equal(storage.replacesInput, false, local);
            assert.equal(storage.storedLoan, false, local);
        }
    }
});

test("an instance has its class and its arguments in its name", () => {
    const assembly = compile({
        "entry.ts": `
class Point implements Copy { readonly x: int32; constructor(x: int32) { this.x = x; } }
class Box<T extends Copy> {
    readonly value: T;
    constructor(value: T) { this.value = value; }
    count<U extends Copy>(other: U): int32 { return 2; }
}
function first<T extends Copy, N extends comptime<uint32>>(values: T[N], other: T): origins<T, other> { return other; }
export function run(): int32 {
    const box = new Box<Point | null>(new Point(1));
    const values: int32[3] = [1, 2, 3];
    return box.count<int32>(first<int32, 3>(values, 4));
}
`,
    });
    const program = assembly.program;
    assert.deepEqual(names(program), [
        "Box<Point | null>.constructor",
        "Box<Point | null>.count<int32>",
        "Point.constructor",
        "first<int32, 3>",
        "run",
    ]);
});

test("constructor arguments show normalized templates and share forwarding aliases", () => {
    const assembly = compile({
        "entry.ts": `
class Box<T> {}
class Pair<A, B> {}
class Never {}
type Wrap<T> = Box<T>;
type Fixed<T> = Pair<T, Never>;
type Deep<T> = Box<Pair<T, Box<Never>>>;
class Holder<F extends typefn<1>> { size<G extends typefn<2>>(): int32 { return 1; } }
function probe<F extends typefn<1>, T, N extends comptime<uint32>>(value: F<T>): int32 { return int32(1) << N; }
export function run(a: Box<boolean>, b: Pair<string, Never>, c: Deep<int32>, d: Holder<Box>): int32 {
    return probe<Box, boolean, 3>(a) + probe<Wrap, boolean, 3>(a) + probe<Fixed, string, 1>(b) + probe<Deep, int32, 1>(c)
        + d.size<Pair>() + new Holder<Fixed>().size<Pair>();
}
`,
    });
    const program = assembly.program;
    assert.deepEqual(names(program), [
        "Holder<Box<_>>.size<Pair<_, _>>",
        "Holder<Pair<_, Never>>.size<Pair<_, _>>",
        "probe<Box<Pair<_, Box<Never>>>, int32, 1>",
        "probe<Box<_>, boolean, 3>",
        "probe<Pair<_, Never>, string, 1>",
        "run",
    ]);
});

test("types that a signature only names have a layout and a text", () => {
    const assembly = compile({
        "entry.ts": `
class Named { readonly n: int32; constructor() { this.n = 1; } }
interface Seen { show(other: Named): string; }
export function run(use: (a: Named, b: mut<int32>, c: owned<string>) => int32 | null): int32 { return 1; }
export function other(value: Seen): string { return "x"; }
`,
    });
    const program = assembly.program;
    assert.deepEqual(
        range(api.classCount(program)).map(i => api.className(program, i)),
        ["Named"],
    );
    assert.deepEqual(
        range(api.interfaceCount(program)).map(i => api.interfaceName(program, i)),
        ["Seen"],
    );
    assert.equal(api.classId(program, 0), null);
    assert.ok(
        types(program).has("(Named, mut<int32>, owned<string>) => int32 | null"),
        [...types(program).keys()].join("; "),
    );
});

test("the types of a signature have a layout, also if the body gives no value of them", () => {
    const named = [
        "class Named {}",
        "class Named { readonly n: int32; constructor() { this.n = 1; } }",
        "interface Named { show(): string; }",
    ];
    const forms = [
        ["function*", "Sequence<Named>"],
        ["async function*", "AsyncSequence<Named>"],
        ["async function", "Task<Named>"],
        ["function*", "Sequence<{ part: Named }>"],
        ["async function*", "AsyncSequence<Named | null>"],
        ["function", "Named"],
    ];
    for (const declared of named) {
        for (const [form, result] of forms) {
            for (const body of ["", 'throw new Error("none");']) {
                if (body === "" && !form.endsWith("*")) {
                    continue;
                }
                const source = `${declared}\nexport ${form} run(): ${result} { ${body} }`;
                const assembly = compile({ "entry.ts": source });
                const program = assembly.program;
                assert.deepEqual(
                    [
                        ...range(api.classCount(program)).map(i => api.className(program, i)),
                        ...range(api.interfaceCount(program)).map(i => api.interfaceName(program, i)),
                    ],
                    ["Named"],
                    source,
                );
                agrees(assembly);
            }
        }
    }
});

test("the program says which types have a copy", () => {
    const source = `
class Plain { readonly n: int32; constructor() { this.n = 1; } }
class Written implements Clone { readonly n: int32; constructor() { this.n = 1; } }
class Small implements Copy { readonly n: int32; constructor() { this.n = 1; } }
class View { readonly text: borrow<string, text>; constructor(text: string) { this.text = text; } }
class CopiedView implements Clone { readonly text: borrow<string, text>; constructor(text: string) { this.text = text; } }
class Editor { value: mut<Plain, value>; constructor(value: mut<Plain>) { this.value = value; } }
export function run(a: Plain, b: Written, c: Small, d: View, e: CopiedView, f: Editor, g: { a: Plain }, h: { a: Written }, i: { a: View },
    j: { a: CopiedView }, k: { a: Editor }, l: Written | Small | null, m: Written | Plain, n: Written | null, o: { a: Written | null, b: int32 },
    p: int32[], q: { a: int32[] }, r: Plain[2], s: () => int32): Written | null {
    if (is<Written>(m)) return m.clone();
    return null;
}
`;
    const assembly = compile({ "entry.ts": source });
    const program = assembly.program;
    const answers = Object.fromEntries(
        [...types(program)]
            .filter(([text]) => !text.includes("=> Written"))
            .map(([text, i]) => {
                try {
                    return [text, api.copies(program, i)];
                } catch {
                    return [text, null];
                }
            }),
    );
    const expected = {
        Plain: false,
        Written: true,
        Small: true,
        View: false,
        CopiedView: true,
        Editor: false,
        "{ a: Plain }": false,
        "{ a: Written }": true,
        "{ a: View }": false,
        "{ a: CopiedView }": true,
        "{ a: Editor }": false,
        "Written | null": true,
        "{ a: Written | null, b: int32 }": true,
        "int32[]": false,
        "{ a: int32[] }": false,
        "Plain[2]": false,
        "() => int32": false,
        int32: true,
        string: true,
    };
    for (const [name, answer] of Object.entries(expected)) {
        assert.equal(answers[name], answer, `${name} in ${JSON.stringify(answers)}`);
    }
    const union = parts =>
        Object.entries(answers).find(([text]) => text.split(" | ").sort().join() === [...parts].sort().join())?.[1];
    assert.equal(union(["Written", "Small", "null"]), true);
    assert.equal(union(["Written", "Plain"]), false);
    agrees(assembly);
});

test("the text of an array says the outer size first", () => {
    const assembly = compile({
        "entry.ts": `
export function run(a: int32[2][3], b: int32[][3], c: int32[2][], d: (int32 | null)[], e: ((n: int32) => int32)[]): int32 { return b[0][1]; }
`,
    });
    const program = assembly.program;
    const known = types(program);
    for (const text of [
        "int32[2][3]",
        "int32[3]",
        "int32[][3]",
        "int32[2][]",
        "int32[]",
        "(int32 | null)[]",
        "((int32) => int32)[]",
    ]) {
        assert.ok(known.has(text), text + " in " + [...known.keys()].join("; "));
    }
});

test("the text of a type has a limit", () => {
    const pairs = "BCDEFGH"
        .split("")
        .map((name, i) => `type ${name} = Pair<${"ABCDEFG"[i]}, ${"ABCDEFG"[i]}>;`)
        .join(" ");
    const assembly = compile({
        "entry.ts": `
class Pair<T, U> { readonly a: origins<T, a>; readonly b: origins<U, b>; constructor(a: owned<T>, b: owned<U>) { this.a = move(a); this.b = move(b); } }
type A = Pair<int32, int32>; ${pairs}
export function run(value: H): int32 { return 1; }
`,
    });
    const program = assembly.program;
    const longest = Math.max(...[...types(program).keys()].map(text => text.length));
    assert.ok(longest > 100 && longest < 1000, String(longest));
});

test("structural fields keep their own read and owned access", () => {
    const { program } = compile({
        "entry.ts": `
type Entry<K, V> = { key: borrow<K>; value: borrow<V> };
type Mixed = { slot: borrow<string>; stamp: int32 };
export function run(a: Entry<string, string>, b: Mixed): void {}
`,
    });
    const rows = api.contents(program);
    const known = [...types(program)];
    function check(field, modes, read, change) {
        const match = known.find(([name]) => name.startsWith("{ " + field + ":"));
        assert.ok(match, JSON.stringify(known));
        const [, id] = match;
        assert.deepEqual(api.fieldModes(rows, id), modes);
        assert.equal(api.reads(rows, id), read);
        assert.equal(api.changes(rows, id), change);
    }
    check("key", ["read", "read"], true, false);
    check("slot", ["read", "owned"], true, false);
});

test("what a type contains", () => {
    const assembly = compile({
        "entry.ts": `
class Plain { readonly n: int32; constructor() { this.n = 1; } }
class View { readonly text: borrow<string, text>; constructor(text: string) { this.text = text; } }
class Editor { plain: mut<Plain, plain>; constructor(plain: mut<Plain>) { this.plain = plain; } }
class Outer { readonly view: View | null; constructor(view: owned<View>) { this.view = move(view); } }
class Around { readonly inner: borrow<Outer, inner>; constructor(inner: Outer) { this.inner = inner; } }
class Handler { readonly run: (n: int32) => int32; constructor() { this.run = n => n; } }
interface Shown { show(): string; }
class Screen { readonly item: Shown | null; constructor() { this.item = null; } }
class Leaf { next: Tree | null; readonly plain: Plain; constructor() { this.next = null; this.plain = new Plain(); } }
class Marker<T> {}
class Tree { leaf: Leaf[] | null; parent: Marker<Tree> | null; constructor() { this.leaf = null; this.parent = null; } }
class Holder { readonly tree: Tree; constructor() { this.tree = new Tree(); } }
class Upward { up: Marker<Upward> | null; constructor() { this.up = null; } }
export function run(a: Plain, b: View, c: Editor, d: Outer, e: Around, f: Handler, g: Screen, h: Holder, i: Upward): int32 { return 1; }
`,
    });
    const program = assembly.program;
    const known = types(program),
        rows = api.contents(program);
    const facts = name => {
        const type = known.get(name);
        assert.notEqual(type, undefined, name);
        return ["reads", "changes", "functions", "interfaces"].filter(key => api[key](rows, type));
    };
    const all = Object.fromEntries(
        ["Plain", "View", "Editor", "Outer", "Around", "Handler", "Screen", "Tree"].map(name => [name, facts(name)]),
    );
    assert.deepEqual(all, {
        Plain: [],
        View: ["reads"],
        Editor: ["changes"],
        Outer: ["reads"],
        Around: ["reads"],
        Handler: ["functions"],
        Screen: ["interfaces"],
        Tree: [],
    });
    const group = name => api.group(rows, known.get(name));
    assert.notEqual(group("Tree"), null);
    for (const name of ["Leaf", "Leaf[]"]) {
        assert.equal(group(name), group("Tree"), name);
    }
    for (const name of ["Plain", "Holder", "Upward", "Marker<Tree>", "Marker<Upward>", "View"]) {
        assert.equal(group(name), null, name);
    }
});

test("a line and a column for each offset", () => {
    const text = "// é𝒳\r\nexport function run(): int32 {\n    return 1;\n}\n// a\u2028// b";
    const assembly = compile({ "entry.ts": text });
    const program = assembly.program;
    let line = 0,
        start = 0;
    for (let offset = 0; offset <= text.length; offset += 1) {
        assert.deepEqual(
            [api.line(program, 0, offset), api.column(program, 0, offset)],
            [line, offset - start],
            "offset " + offset,
        );
        if (text[offset] === "\n" || text[offset] === "\u2028") {
            line += 1;
            start = offset + 1;
        }
    }
});

test("an entry reaches what it calls, releases, builds and shows, and nothing else", () => {
    const assembly = compile({
        "lib.ts": `
export class Held { n: int32; constructor() { this.n = 1; } @drop drop(this: mut<Held>): void { this.n = hidden(); } }
function hidden(): int32 { return 0; }
export function far(): int32 { return 3; }
`,
        "entry.ts": `
import { far, Held } from "./lib.js";
interface Shown { show(): int32; }
class Item implements Shown { constructor() {} show(): int32 { return near(); } unused(): int32 { return 9; } }
function near(): int32 { return 4; }
function named(n: int32): int32 { return n; }
function take(value: Shown): int32 { return value.show(); }
export function released(): int32 { const held = new Held(); return 1; }
export function shown(): int32 { return take(new Item()); }
export function called(): int32 { const f = (n: int32): int32 => n + far(); return f(1); }
export function value(): int32 { const use: (n: int32) => int32 = named; return use(2); }
`,
    });
    const program = assembly.program;
    const all = range(api.instanceCount(program));
    const entries = [...api.programEntries(program)].map(row => row.name);
    const at = name => {
        const reach = api.reachOf(assembly, entries.indexOf(name));
        const list = all
            .filter(i => api.reaches(reach, i))
            .map(i => api.instanceText(program, i) + (api.linked(reach, i) ? "*" : ""));
        return [list.sort(), api.reachedBodies(reach)];
    };
    assert.deepEqual(at("released"), [["Held.constructor*", "Held.drop*", "hidden", "released"], 4]);
    assert.deepEqual(at("shown"), [["Item.constructor", "Item.show", "near", "shown", "take"], 5]);
    assert.deepEqual(at("called"), [["called", "far*"], 3]);
    assert.deepEqual(at("value"), [["named", "value"], 2]);
    agrees(assembly);
});

test("only the terminal method discharges an owned receiver by its fields", () => {
    const assembly = compile({
        "entry.ts": `
class Tx {
    @finish end(this: owned<Tx>): void {}
    pass(this: owned<Tx>): void { move(this).end(); }
}
export function run(): void { const tx = new Tx(); move(tx).pass(); }
`,
    });
    const program = assembly.program;
    const names = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
    for (const name of ["Tx.end", "Tx.pass", "run"]) {
        const i = names.indexOf(name);
        assert.ok(i >= 0, name);
        assert.equal(api.terminal(program, i), name === "Tx.end", name);
        assert.equal(api.waits(program, i), false, name);
        assert.equal(api.yields(program, i), false, name);
    }
});

test("a body says whether it waits and whether it gives a sequence", () => {
    const assembly = compile({
        "entry.ts": `
class Bag {
    constructor() {}
    async wait(): Task<int32> { return 1; }
    *plain(this: owned<Bag>): Sequence<int32> { yield 1; }
    async *both(this: owned<Bag>): AsyncSequence<int32> { yield 1; }
}
export async function run(): Task<int32> {
    let sum = await new Bag().wait();
    for (const n of new Bag().plain()) sum += n;
    for await (const n of new Bag().both()) sum += n;
    const next = (n: int32): int32 => n + 1;
    const later = async (n: int32): Task<int32> => n;
    return await later(next(sum));
}
`,
    });
    const program = assembly.program;
    const count = api.instanceCount(program),
        forms = position => [api.waits(program, position), api.yields(program, position)];
    const methods = Object.fromEntries(range(count).map(i => [api.instanceText(program, i), forms(i)]));
    assert.deepEqual(methods, {
        run: [true, false],
        "Bag.constructor": [false, false],
        "Bag.wait": [true, false],
        "Bag.plain": [false, true],
        "Bag.both": [true, true],
    });
    assert.deepEqual(
        range(api.bodyCount(program) - count).map(i => forms(count + i)),
        [
            [false, false],
            [true, false],
        ],
    );
});

test("constant and slot yields both account for their offer homes", () => {
    agrees(compile({ "entry.ts": "export function* give(x: owned<int32>): Sequence<int32> { yield 1; yield x; }" }));
});
test("an asynchronous sequence releases an item that nobody took", () => {
    const assembly = compile(
        {
            "entry.ts": `
class Item { constructor() {} @drop close(this: mut<Item>): void {} }
export async function* asynchronous(): AsyncSequence<Item> { yield new Item(); }
export function* plain(): Sequence<Item> { yield new Item(); }
`,
        },
        ["entry.ts"],
        {},
        {},
        { instances: 1000, application: false, executor: false, frame: true },
    );
    const program = assembly.program;
    const texts = range(api.instanceCount(program)).map(i => api.instanceText(program, i)),
        close = texts.indexOf("Item.close");
    const entries = [...api.programEntries(program)].map(row => row.name);
    assert.deepEqual(
        ["asynchronous", "plain"].map(name => api.reaches(api.reachOf(assembly, entries.indexOf(name)), close)),
        [true, false],
    );
});

test("the release of a value of an open type can fail only in the instances where it does", () => {
    // Whether a call in the function can fail.
    const functions = [
        ["one", "items: mut<int32[]>", "clear", false],
        ["two", "items: mut<Task<void>[]>", "clear", true],
        ["three", "items: mut<Bag<int32>>", "forget", false],
        ["four", "items: mut<Bag<Task<void>>>", "forget", true],
    ];
    for (const order of [functions, functions.toReversed()]) {
        const assembly = compile({
            "entry.ts": `
function clear<T>(items: mut<T[]>): void { items.clear(); }
class Bag<T> {
    values: T[];
    constructor(values: owned<T[]>) { this.values = move(values); }
    clear(this: mut<Bag<T>>): void { this.values.clear(); }
}
function forget<T>(items: mut<Bag<T>>): void { items.clear(); }
${order.map(([name, input, call]) => `export function ${name}(${input}): void { ${call}(items); }`).join("\n")}
`,
        });
        const program = assembly.program;
        const fails = new Map(
            range(api.instanceCount(program)).map(i => [api.instanceText(program, i), api.failing(program, i)]),
        );
        for (const [name, , , expected] of functions) {
            assert.equal(fails.get(name), expected, name);
        }
    }
});

test("the blocks of nested statements form a tree in the order of the source", () => {
    const assembly = compile({
        "entry.ts": `
export function run(n: int32): int32 {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < n; i += 1) {
        try { if (i === 3) continue; while (sum > 10) { if (n > 5) break; sum -= 1; } sum += n > 1 ? 1 : 2; }
        catch (error) { sum = 7; }
        finally { if (sum > 3 && n > 2) sum -= 1; else { sum += 1; } }
    }
    const f = (x: int32): int32 => { if (x > 1) return x; return 0; };
    return f(sum);
}
`,
    });
    const program = assembly.program;
    assert.equal(api.bodyCount(program), 2);
    agrees(assembly);
});

// `f` is applied to a number, which has no field, and to a record, which has it.
const tested = "function f<T>(x: T, n: int32): int32 { if (has<{ v: int32 }>(x)) { BODY } return 0; }";
const small =
    "class Inner { constructor() {} } class Big { readonly inner: Inner; constructor() { this.inner = new Inner(); } }";

test("an instance has nothing that only a branch needs that never runs", () => {
    const parts = [
        small,
        "function helper(i: int32): int32 { const b = new Big(); return i + kept(b); }",
        "function kept(b: Big): int32 { return 1; }",
        tested.replace("BODY", "return helper(x.v);"),
    ];
    const deadAssembly = compile({
        "entry.ts": [...parts, "export function run(): int32 { return f(1, 1); }"].join("\n"),
    });
    const dead = deadAssembly.program;
    assert.deepEqual(
        names(dead).map(name => name.replace(/<.*/, "")),
        ["f", "run"],
    );
    assert.equal(
        types(dead).has("Big") && range(api.classCount(dead)).some(i => api.className(dead, i) === "Big"),
        false,
    );
    agrees(deadAssembly);
    const liveAssembly = compile({
        "entry.ts": [...parts, "export function run(): int32 { return f({ v: 1 }, 1); }"].join("\n"),
    });
    const live = liveAssembly.program;
    assert.deepEqual(
        names(live)
            .map(name => name.replace(/<.*/, ""))
            .filter(name => name === "helper" || name === "kept"),
        ["helper", "kept"],
    );
    assert.equal(
        range(api.classCount(live)).some(i => api.className(live, i) === "Big"),
        true,
    );
    agrees(liveAssembly);
});

test("a declared name that nothing uses has no slot, and its type no layout", () => {
    const unusedAssembly = compile({ "entry.ts": `${small}\nexport function run(): int32 { let z: Big; return 1; }` });
    const unused = unusedAssembly.program;
    assert.equal(range(api.classCount(unused)).length, 0);
    agrees(unusedAssembly);
    const deadAssembly = compile({
        "entry.ts": `${small}\n${tested.replace("BODY", "let z: Big; return x.v;")}\nexport function run(): int32 { return f({ v: 1 }, 1); }`,
    });
    const dead = deadAssembly.program;
    assert.equal(range(api.classCount(dead)).length, 0);
    agrees(deadAssembly);
});

test("the rows that are left are used, whatever stands in the branches", () => {
    const branches = [
        "for (let i: int32 = 0; i < n; i += 1) { if (i > 2) break; else continue; } return x.v;",
        'try { if (n > 1) throw new Error("a"); } catch (e) { return x.v; } finally { twice(n); } return 2;',
        "const v = x.v; const add = (k: int32): int32 => { const more = (m: int32): int32 => m + k; return more(v); }; return add(n);",
        "const list: int32[] = [x.v, 2, 3]; let sum: int32 = 0; for (const e of list) sum += e; return sum;",
        "return x.v + (n > 1 ? twice(n) : n > 0 ? twice(n + 1) : 3);",
        "let list: int32[] = [x.v, 2, 3]; let [, high]: mut<Slice<int32>> = list.split(1); high[0] = n; return list[1];",
        "const list: int32[3] = [x.v, 2, 3]; for (let i: uint32 = 0; i < 3; i += 1) { const [low, high] = list.split(i); if (n > 2) return high[0]; }",
    ];
    for (const body of branches) {
        for (const given of ["1", "{ v: 1 }"]) {
            agrees(
                compile({
                    "entry.ts": [
                        "function twice(value: int32): int32 { return value * 2; }",
                        tested.replace("BODY", body),
                        `export function run(): int32 { return f(${given}, 1); }`,
                    ].join("\n"),
                }),
            );
        }
    }
});

test("cursor calls keep user sites even with a target counterpart", () => {
    const entry = `import { operators } from "lang:arithmetic";
class Walk {
    values: borrow<int32[], values>;
    i: uint32;
    constructor(values: int32[]) { this.values = values; this.i = 0; }
    [operators.next](this: mut<Walk>): borrow<int32 | null, values> {
        if (this.i === this.values.len()) return null;
        const position = this.i;
        this.i += 1;
        return this.values[position];
    }
}
class Bag {
    items: int32[];
    constructor() { this.items = [1]; }
    [operators.iterate](this: Bag): origins<Walk, this> { return new Walk(this.items); }
}
export function add(all: Bag): int32 {
    let sum: int32 = 0;
    for (const item of all) sum += item;
    return sum;
}`;
    const alone = [...api.languagePlaces(compile({ "entry.ts": entry }).program)];
    assert.deepEqual(alone, []);
    const target = "export function f(): int32 { return 1; }",
        all = `export function f(): int32 { return 2; } ${"// a longer file\n".repeat(20)}`;
    const files = { "entry.ts": entry, "p.t.ts": target };
    assert.deepEqual([...api.languagePlaces(compile(files, ["entry.ts", "p.t.ts"], { "p.ts": all }).program)], alone);
});

endTests(() => api, compile, types, range);
failureTests(() => api, compile, range);

test("the layout, constructor and read of a recursive callable field use one type", () => {
    for (const ring of [["Self"], ["A", "B"], ["B", "A"], ["A", "B", "C"]]) {
        const classes = ring.map(
            (owner, i) => `class ${owner}<F extends typefn<1>> {
    data: F<${ring[(i + 1) % ring.length]}<F>> | null;
    constructor() { this.data = null; }
}`,
        );
        const inputs = ring.map(name => `x${name}: ${name}<Id>`);
        const reads = ring.map(name => `x${name}.data === null`);
        const args = ring.map(name => `new ${name}<Id>()`);
        const assembly = compile({
            "entry.ts": `type Id<T> = (x: T) => T;
${classes.join("\n")}
function read(${inputs.join(", ")}): int32 { return ${reads.join(" && ")} ? 1 : 2; }
export function run(): int32 { return read(${args.join(", ")}); }`,
        });
        const program = assembly.program;
        for (const name of ring) {
            const ids = [...api.fieldIdentities(program, types(program).get(name + "<Id>"))];
            assert.equal(ids.length, 3, name);
            assert.deepEqual(ids, [ids[0], ids[0], ids[0]], name + " " + ids);
        }
    }
});

test("closed class fields retain visibility independently of readonly", () => {
    const assembly = compile({
        "entry.ts": `
class Fields {
    private hidden: int32;
    readonly fixed: int32;
    private readonly stored: int32;
    open: int32;
    constructor() {
        this.hidden = 1;
        this.fixed = 2;
        this.stored = 3;
        this.open = 4;
    }
}
export function read(input: Fields): int32 { return input.open; }
`,
    });
    const program = assembly.program;
    const type = types(program).get("Fields");
    assert.deepEqual(
        range(4).map(i => api.fieldFlags(program, type, i)),
        ["private", "readonly", "private readonly", "public"],
    );
});

test("the steps of an origin name the fields of the closed type at each depth", () => {
    const assembly = compile({
        "entry.ts": `
class Box<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Pair { left: borrow<string, a>; right: borrow<string, b>; constructor(a: string, b: string) { this.left = a; this.right = b; } }
class Outer<T> {
    first: Box<T>;
    second: borrow<string, c>;
    constructor(first: owned<Box<T>>, c: string) { this.first = move(first); this.second = c; }
}
export function run(): string {
    const a = "a";
    const b = "b";
    const c = "c";
    const outer = new Outer<Pair>(new Box<Pair>(new Pair(a, b)), c);
    const both = { left: outer.first.value.left, right: outer.second };
    return both.right;
}
`,
    });
    const program = assembly.program;
    const type = name => types(program).get(name);
    assert.equal(api.originFields(program, type("Pair")), " 0:.left 1:.right");
    assert.equal(api.originFields(program, type("Box<Pair>")), " 0:.value.left 0:.value.right");
    assert.equal(api.originFields(program, type("Outer<Pair>")), " 0:.first.value.left 0:.first.value.right 1:.second");
});

test("a generic-only or constant-only library root is distinct from an imported module", () => {
    const assembly = compile(
        {
            "entry.ts": 'import { value } from "./helper.js"; export function run(): int32 { return value(); }',
            "helper.ts": "export function value(): int32 { return 1; }",
            "open.ts": "export function id<T>(x: owned<T>): T { return move(x); }",
            "constants.ts": "export const answer: int32 = 42;",
        },
        ["entry.ts", "open.ts", "constants.ts"],
    );
    assert.equal(api.namedEntry(assembly, "entry.ts", "run"), "Entry");
    assert.equal(api.namedEntry(assembly, "open.ts", "id"), "Missing");
    assert.equal(api.namedEntry(assembly, "constants.ts", "answer"), "Missing");
    assert.equal(api.namedEntry(assembly, "helper.ts", "value"), "InvalidRoot");
});

test("an otherwise unused forwarded alias publishes copy evidence for its union and both arms", () => {
    const assembly = compile({
        "types.ts": "export type Variant = { first: int32 } | { second: string };",
        "entry.ts": 'export { Variant as Public } from "./types.js"; export function run(): int32 { return 1; }',
    });
    const program = assembly.program;
    assert.deepEqual([...api.aliasLayout(program)], [true, true, true]);
    assert.deepEqual(
        range(api.instanceCount(program)).map(i => api.instanceText(program, i)),
        ["run"],
    );
});

test("an alias exposes a layout without asking for a hook or consuming an instance", () => {
    const box = "class Box<T> { constructor() {} @drop end(this: mut<Box<T>>): void {} }";
    const alias = "export type A = Box<int32>;";
    const make = "function make(): Box<int32> { return new Box<int32>(); }";
    const forwarded = { "types.ts": box + alias, "entry.ts": 'export { A as Public } from "./types.js";' };
    for (const files of [forwarded, { "entry.ts": box + alias }]) {
        const assembly = compile(files, ["entry.ts"], {}, {}, { instances: 0 });
        const program = assembly.program;
        assert.deepEqual(names(program), []);
        assert.equal(api.classCount(program), 1);
        assert.equal(api.copies(program, types(program).get("Box<int32>")), false);
        assert.equal(api.aliasCleanup(program), false);
    }
    const hiddenAssembly = compile({ "entry.ts": box + alias + make });
    const hidden = hiddenAssembly.program;
    assert.deepEqual(names(hidden), []);
    assert.equal(api.classCount(hidden), 1);
    assert.equal(api.aliasCleanup(hidden), false);
    for (const declarations of [
        [alias, "export " + make],
        ["export " + make, alias],
    ]) {
        const assembly = compile({ "entry.ts": [box, ...declarations].join(" ") });
        const program = assembly.program;
        assert.deepEqual(names(program), ["Box<int32>.constructor", "Box<int32>.end", "make"]);
        assert.equal(api.classCount(program), 1);
        assert.equal(api.aliasCleanup(program), true);
        const hook = range(api.instanceCount(program)).find(i => api.instanceText(program, i) === "Box<int32>.end");
        assert.equal(api.reaches(api.reachOf(assembly, 0), hook), true);
    }
});

test("an alias reaches the layout behind an interface result without creating bodies", () => {
    const declarations = [
        "class Item<T> { @drop end(this: mut<Item<T>>): void {} }",
        "interface Source<T> { next(): Item<T>; }",
        "export type Numbers = Source<int32>;",
        "export type Also = Source<int32>;",
    ];
    const assembly = compile({ "entry.ts": declarations.join(" ") }, ["entry.ts"], {}, {}, { instances: 0 });
    const program = assembly.program;
    assert.deepEqual(names(program), []);
    assert.equal(api.interfaceCount(program), 1);
    assert.equal(api.classCount(program), 1);
    assert.equal(api.copies(program, types(program).get("Item<int32>")), false);
});

test("logical paths, declarations and argument names survive selection", () => {
    assert.deepEqual([...api.packagePaths()], ["@tsonic/common", "lib_2", "lib_2", "lib_3", "lib_4", "lib_1"]);
    const files = {
        "a/leaf.ts": "type Line = {key: string}; export function line(): Line {return {key:'one'};}",
        "b/leaf.ts": "export function pair(): {qty: int32, amount: int32} {return {qty:3, amount:5};}",
        "box.ts":
            "class Box<T> { constructor() {} } function wrap<T>(x: T): Box<T> {return new Box<T>();} export function box(): Box<int32> {return wrap<int32>(2);}",
    };
    const names = () => [...api.outputNames(compile(files, Object.keys(files)).program)];
    const actual = names();
    assert.deepEqual(names(), actual);
    assert.deepEqual(actual.slice(0, 5), ["app/a/leaf", "line", "Line", "Line", "app/a/leaf"]);
    const pair = "Record_amount_qty";
    assert.deepEqual(actual.slice(5, 10), ["app/b/leaf", "pair", pair, pair, ""]);
    assert.deepEqual(actual.slice(10, 15), ["app/box", "box", "Box", "Box_int32", "app/box"]);
    assert.ok(actual.includes("wrap_int32"));
    assert.equal(actual.at(-1), "count_2");
});

function importNames(program) {
    const rows = api.importNames(program);
    const results = [];
    for (let i = 0; i < rows.length; i += 3) {
        results.push(rows[i] + ":" + rows[i + 1] + ":" + rows[i + 2]);
    }
    return results;
}

test("named imports keep the consuming file's spelling through re-exports and overloads", () => {
    const files = {
        "origin.ts": [
            "export function size(x: int32): int32 {return x;}",
            "export function size(x: boolean): int32 {return x ? 1 : 0;}",
            "export const amount: int32 = 3;",
        ].join("\n"),
        "mid.ts": 'export { size as extent, amount } from "./origin.ts";',
        "a.ts": 'import { extent as measure, amount as base } from "./mid.ts"; export function a(): int32 {return measure(base) + measure(true);}',
        "b.ts": 'import { extent } from "./mid.ts"; export function b(): int32 {return extent(false);}',
    };
    assert.deepEqual(
        importNames(compile(files, ["b.ts", "a.ts"]).program).sort(),
        [
            "a:type:-",
            "a:size:measure",
            "a:size:measure",
            "a:amount:base",
            "b:type:-",
            "b:size:extent",
            "b:size:extent",
        ].sort(),
    );
});

test("an explicit import rename wins over an unrenamed import and then the first rename wins", () => {
    const files = {
        "source.ts": "export function size(): int32 {return 2;}",
        "entry.ts":
            'import {size, size as measure, size as another} from "./source.ts"; export function run(): int32 {return size() + measure() + another();}',
    };
    assert.deepEqual(importNames(compile(files).program), ["run:type:-", "run:size:measure"]);
});

test("type imports name a class application or its closed alias only in the consuming file", () => {
    const files = {
        "source.ts":
            "export class Box<T> {constructor(){}} export type NumberBox = Box<int32>; export function make(): NumberBox {return new Box<int32>();}",
        "a.ts": 'import type {Box as Package} from "./source.ts"; import {make} from "./source.ts"; export function one(): Package<int32> {return make();}',
        "b.ts": 'import type {NumberBox as LocalBox} from "./source.ts"; import {make} from "./source.ts"; export function two(): LocalBox {return make();}',
        "c.ts": 'import * as source from "./source.ts"; export function three(): source.NumberBox {return source.make();}',
    };
    assert.deepEqual(
        importNames(compile(files, ["a.ts", "b.ts", "c.ts"]).program).sort(),
        ["one:type:Package", "one:make:make", "two:type:LocalBox", "two:make:make", "three:type:-"].sort(),
    );
});

function closedClassNames(files, roots = ["entry.ts"]) {
    const program = compile({ "id.ts": "export class Id<T> { constructor() {} }", ...files }, roots).program;
    const rows = api.outputNames(program);
    const output = {};
    for (let i = 0; i < rows.length && rows[i].startsWith("app/"); i += 5) {
        output[rows[i + 1]] = [rows[i + 2], rows[i + 3], rows[i + 4]];
    }
    return output;
}

test("a closed class alias names both the alias and an expanded application", () => {
    const names = closedClassNames({
        "entry.ts": [
            'import { Id } from "./id.ts";',
            "class Slot { constructor() {} }",
            "type SlotId = Id<Slot>;",
            "export function spelled(): SlotId { return new Id<Slot>(); }",
            "export function direct(): Id<Slot> { return new Id<Slot>(); }",
        ].join("\n"),
    });
    assert.deepEqual(names.spelled, ["SlotId", "SlotId", "app/entry"]);
    assert.deepEqual(names.direct, names.spelled);
});

test("closed class aliases use declaration order within the same module", () => {
    const names = closedClassNames({
        "entry.ts":
            'import {Id} from "./id.ts"; type Zed = Id<int32>; type Alpha = Zed; export function read(): Alpha {return new Id<int32>();}',
    });
    assert.deepEqual(names.read, ["Zed", "Zed", "app/entry"]);
});

test("a selected closed class alias takes precedence over an earlier local name", () => {
    const names = closedClassNames({
        "entry.ts":
            'import {Id} from "./id.ts"; type Hidden = Id<int32>; export type LocalId = Hidden; export function read(): Hidden {return new Id<int32>();}',
    });
    assert.deepEqual(names.read, ["LocalId", "LocalId", "app/entry"]);
});

test("the same alias in two modules names distinct closed classes at their own homes", () => {
    const names = closedClassNames(
        {
            "a.ts": 'import {Id} from "./id.ts"; type ScopeId = Id<int32>; export function one(): ScopeId {return new Id<int32>();}',
            "b.ts": 'import {Id} from "./id.ts"; type ScopeId = Id<boolean>; export function two(): ScopeId {return new Id<boolean>();}',
        },
        ["b.ts", "a.ts"],
    );
    assert.deepEqual(names.one, ["ScopeId", "ScopeId", "app/a"]);
    assert.deepEqual(names.two, ["ScopeId", "ScopeId", "app/b"]);
});

test("one closed application has the same alias in either root order", () => {
    const files = {
        "a.ts": 'import {Id} from "./id.ts"; type FirstId = Id<int32>; export function one(): FirstId {return new Id<int32>();}',
        "b.ts": 'import {Id} from "./id.ts"; type OtherId = Id<int32>; export function two(): OtherId {return new Id<int32>();}',
    };
    for (const roots of [
        ["b.ts", "a.ts"],
        ["a.ts", "b.ts"],
    ]) {
        const names = closedClassNames(files, roots);
        assert.deepEqual(names.one, ["FirstId", "FirstId", "app/a"]);
        assert.deepEqual(names.two, names.one);
    }
});

test("public type codes and selected aliases are independent of the other entries", () => {
    const source = [
        "export type Row = { grams: uint32 };",
        "export type Other = Row;",
        "export function weigh(): Row { return { grams: 3 }; }",
        "export function pair(): { grams: uint32, cost: uint32 } { return { grams: 3, cost: 4 }; }",
        "export function maybe(): Row | null { return null; }",
        'export function tell(): string { return "ok"; }',
    ].join("\n");
    const names = text => {
        const rows = api.publicResults(compile({ "entry.ts": text }).program);
        const output = {};
        for (let i = 0; i < rows.length; i += 3) {
            assert.match(rows[i + 2], /^[0-9a-f]{8}$/);
            output[rows[i]] = [rows[i + 1], rows[i + 2]];
        }
        return output;
    };
    const before = names(source);
    const after = names(
        "export function extra(): { x: boolean } { return { x: true }; }\n" +
            source.replace("Row | null", "null | Row"),
    );
    assert.deepEqual(Object.keys(before).sort(), ["maybe", "pair", "tell", "weigh"]);
    for (const name of Object.keys(before)) {
        assert.deepEqual(after[name], before[name]);
    }
    assert.equal(before.weigh[0], "Row");
    assert.equal(before.pair[0], "");
    assert.equal(new Set(Object.values(before).map(row => row[1])).size, 4);
});

test("a class private to a comparison form supplies no program site", () => {
    const files = { "p.t.ts": "export function f(): void {}" };
    const forms = { "p.ts": "class A { static readonly a: int32 = 2; } export function f(): void {}" };
    const before = api.publicResults(compile(files, ["p.t.ts"]).program);
    assert.equal(before[0], "f");
    assert.deepEqual(api.publicResults(compile(files, ["p.t.ts"], forms).program), before);
});

test("comparing public field order cannot extend the codes of the class or its users", () => {
    const source = (field, init) =>
        [
            "export class A { x: int32; " + field + " y: int32;",
            "constructor(x: int32, y: int32) { this.x = x; " + init + " this.y = y; } }",
            "export function make(): A { return new A(3, 4); }",
            "export function many(): A[] { return [make()]; }",
        ].join("\n");
    const files = { "p.t.ts": source("private z: int32;", "this.z = 1;") };
    const forms = { "p.ts": source("", "") };
    const before = api.publicResults(compile(files, ["p.t.ts"]).program);
    assert.equal(before.length, 6);
    assert.deepEqual(api.publicResults(compile(files, ["p.t.ts"], forms).program), before);
});

test("each generic instance owns its outer arrow and a distinct arrow inside it", () => {
    const assembly = compile({
        "entry.ts": `
function observe<T>(v: T): void {}
function nest<T>(v: T): void {
    const outer = (): void => { const inner = (): void => observe<T>(v); inner(); };
    outer();
}
export function run(): void { nest<int32>(1); nest<boolean>(true); }
`,
    });
    const program = assembly.program;
    const [count, ...rows] = api.nestedArrows(program);
    assert.equal(count, 4);
    assert.equal(rows.length, 16);
    const edges = new Map(),
        targets = new Set();
    for (let i = 0; i < rows.length; i += 4) {
        const [parent, child, owner, type] = rows.slice(i, i + 4);
        edges.set(parent, { child, owner, type: api.typeText(program, type) });
        targets.add(child);
    }
    assert.equal(targets.size, 4);
    const instances = range(api.instanceCount(program)).map(i => api.instanceText(program, i));
    for (const name of ["int32", "boolean"]) {
        const owner = instances.indexOf(`nest<${name}>`);
        assert.ok(owner >= 0);
        const outer = edges.get(owner),
            inner = edges.get(outer.child);
        assert.deepEqual([outer.owner, inner.owner], [owner, owner]);
        assert.deepEqual([outer.type, inner.type], [name, name]);
    }
});

test("entry and first demand point to the exporting value in each root", () => {
    const direct = "\nexport function open(): int32 { return 1; }";
    const alias = 'export type acquire = int32;\nexport { open as acquire } from "./lib.js";';
    const star = '\n\nexport * from "./lib.js";';
    for (const [source, start] of [
        [alias, alias.lastIndexOf("acquire")],
        [star, star.indexOf("export")],
    ]) {
        const assembly = compile({ "entry.ts": source, "lib.ts": direct });
        assert.equal(api.selectedOrigin(assembly, 0), start);
    }
    assert.equal(api.selectedOrigin(compile({ "entry.ts": direct }), 0), direct.indexOf("open"));
    const main = "\nexport function main(): void {}";
    api.selectedOrigin(compile({ "entry.ts": main }, ["entry.ts"], {}, {}, { instances: 1000, application: true }), 0);
});

traversalTests(() => api, compile);

test("the async traversal request owns the frame deliveries and a separate pending point", () => {
    const assembly = compile(
        {
            "entry.ts": `
async function* items(): AsyncSequence<int32> { yield 1; }
export async function run(): Task<int32> {
    let sum: int32 = 0;
    for await (const n of items()) sum += n;
    return sum;
}`,
        },
        ["entry.ts"],
        {},
        {},
        { frame: true, executor: true },
    );
    assert.equal(api.selectedSuspension(assembly, true), true);
});
test("a literal yield keeps its verified offer home until the next request", () => {
    const assembly = compile(
        { "entry.ts": "export function* give(): Sequence<int32> { yield 1; }" },
        ["entry.ts"],
        {},
        {},
        { frame: true },
    );
    assert.equal(api.selectedSuspension(assembly, false), true);
});
test("a fault before a finalizer cannot propagate directly after storage projection", () => {
    const assembly = compile({
        "entry.ts": `
export function run(n: int32): int32 {
    try { return 4 / n; }
    finally { if (n === 0) throw new Error("zero"); }
}`,
    });
    assert.equal(api.protectedFailure(assembly), true);
});
test("a store in a finalizer keeps a separate installation for each pending transfer", () => {
    const assembly = compile({
        "entry.ts": `
class Item { constructor() {} @drop close(this: mut<Item>): void {} }
export function run(early: boolean): void {
    let item = new Item();
    try { if (early) return; }
    finally { item = new Item(); }
}`,
    });
    assert.ok(api.separateInstalls(assembly) >= 2);
});

test("constant use queries keep program numbers across distinct selections", () => {
    const assembly = compile({
        "entry.ts": `
            export function first(): int32 { return 41; }
            export function second(): int32 { return 83; }
        `,
    });
    const first = api.constantUsers(assembly, 0);
    const second = api.constantUsers(assembly, 1);
    assert.equal(first.length, 1);
    assert.equal(second.length, 1);
    assert.notEqual(first[0], second[0]);
    assert.deepEqual(api.constantUsers(assembly, 0), first);
});
