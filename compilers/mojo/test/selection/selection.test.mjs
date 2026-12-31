import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { caseApi, linkDriver } from "../support/adapter.mjs";

const shared = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { build, outcomeOf } = await shared("current.mjs");
const { projectOf } = await shared("read.mjs");

function input(module, text) {
    return { instance: "app", module, logical: module + ".ts", text };
}

function item(name, text, facts, members) {
    return { id: "edge#" + name, name, text, facts, members };
}

function checked(text, ...files) {
    const items = files.filter(file => file.id !== undefined);
    const source = projectOf({
        modules: [input("entry", text), ...files.filter(file => file.module !== undefined)],
        roots: [["app", "entry"]],
        library: true,
        ambient: items.length ? { app: ["lang:all"], sys: ["lang:all"] } : { app: ["lang:all"] },
        maps: items.length ? [["app", "edge", ["sys", "edge"]]] : [],
        libraries: items.length ? [{ instance: "sys", module: "edge", native: "edge", content: "1", items }] : [],
    });
    const result = api.checkSource(build(caseApi, source));
    if (!result.assembly) {
        throw Error(JSON.stringify(outcomeOf(api, result)).slice(0, 500));
    }
    return result.assembly;
}

function select(program, name = "run") {
    const options = api.createOptions();
    linkDriver(program.program, options);
    const position = api.programEntries(program.program).findIndex(row => row.name === name);
    assert.ok(position >= 0);
    api.selectEntry(options, position);
    return options;
}

function emit(program, options, missing) {
    const { project, diagnostic } = api.emitMojo(program, options);
    if (missing) {
        assert.equal(diagnostic?.code, "MOJO_LINK");
        assert.match(diagnostic.message, missing);
        assert.equal(project, null);
    } else {
        assert.equal(diagnostic, null, diagnostic?.message);
    }
    return project;
}

test("an embedded build selects bounds checks on the same verified program", () => {
    const program = checked(
        'import { unsafe } from "lang:unsafe";\nexport function run(xs: int32[], i: uint32): int32 { return unsafe(() => xs[i]) + xs[i]; }',
    );
    const options = select(program);
    assert.equal(options.test, false);
    for (const mode of [false, true, false]) {
        options.test = mode;
        const code = emit(program, options).files.find(file => file.path.endsWith("/entry.mojo")).text;
        assert.equal(code.match(/checkindex\(/g)?.length ?? 0, mode ? 2 : 1);
        assert.doesNotMatch(code, /\.unsafe_get\(|checkedelement\(|UnsafeAnyOrigin|\bPointer\[/);
    }
});

test("a catch binds only the error it reads", () => {
    for (const [body, form] of [
        ["", /except:/],
        ["return error.message;", /except \w+:/],
    ]) {
        const program = checked(`export function run(xs: string[], i: uint32): string {
            try { return xs[i]; } catch (error) { ${body} }
            ${body ? "" : 'return "empty";'}
        }`);
        const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
        assert.match(text, form);
    }
});

test("a sum of texts in one arm of a choice copies no operand", () => {
    const source = [
        "export function run(p: boolean, n: int32, x: string): string {",
        '    let s = "a"; s = p ? s + x : "b";',
        "    let xs: int32[] = []; xs = [...xs, n];",
        '    if (xs[0] === n) return s; return "";',
        "}",
    ].join("\n");
    const program = checked(source);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    // A sum of texts reads both operands and copies neither.
    assert.doesNotMatch(text, /String\([^\n]*\.copy\(\)/);
});

function facts(...inputs) {
    return { fails: false, reenters: false, thread: "any", requires: "nothing", inputs };
}
const read = { escapes: "no", calls: [] };
function link(options, name, owner = "") {
    api.linkFunction(options, "edge#" + (owner ? owner + "." : "") + name, "native", owner, name);
    api.linkNeeds(options, false);
}

test("selected entries omit unrelated native and local function values", () => {
    const program = checked(
        [
            'import { tick } from "edge";',
            "function two(): int32 { return 2; }",
            "export function local(): () => int32 { return two; }",
            "export function other(): () => int32 { return tick; }",
            "export function run(): int32 { return 1; }",
        ].join("\n"),
        item("tick", "export declare function tick(): int32;", facts()),
    );
    const project = emit(program, select(program));
    for (const file of project.files) {
        assert.doesNotMatch(file.text, /^def two\(|^from native import tick/m);
    }
    emit(program, select(program, "other"), /No link for edge#tick/);
});

test("a module, another module of the same output spelling and a folder have distinct paths", () => {
    const program = checked(
        [
            'import { a } from "./a.b";',
            'import { b } from "./a_b";',
            'import { c } from "./a_b/c";',
            "export function run(): int32 { return a() + b() + c(); }",
        ].join("\n"),
        input("a.b", "export function a(): int32 { return 1; }"),
        input("a_b", "export function b(): int32 { return 2; }"),
        input("a_b/c", "export function c(): int32 { return 3; }"),
    );
    const { files } = emit(program, select(program));
    const names = files
        .filter(file => /^def [abc]\(/m.test(file.text))
        .map(file => file.path)
        .sort();
    assert.deepEqual(
        names,
        ["a_b/c", "a_b_file", "a_b_module"].map(name => "tsonic_program/app/" + name + ".mojo"),
    );
});

function generic(type, preface = "") {
    return checked(
        [
            'import { inspect } from "edge";',
            preface,
            "export function run(): uint32 { return inspect<" + type + ">([]); }",
        ].join("\n"),
        item("inspect", "export declare function inspect<T>(items: T[]): uint32;", facts(read)),
    );
}

function bound(program, trait, expected, position = 0, path = [0]) {
    const options = select(program);
    link(options, "inspect");
    api.linkParameter(options, 0, position, path, trait);
    emit(program, options, expected);
}

for (const [type, preface, accepted, rejected, message] of [
    [
        "int32",
        "",
        ["TrivialRegisterPassable", "Stringable", "Writable", "Equatable", "Hashable"],
        ["Identifiable", "Unrelated"],
        "Int32",
    ],
    ["string", "", ["Copyable", "ImplicitlyCopyable"], ["TrivialRegisterPassable"], "String"],
    ["int32 | null", "", ["ImplicitlyCopyable"], ["Identifiable"], "a union"],
]) {
    test("native parameter traits for " + type, () => {
        const program = generic(type, preface);
        for (const trait of accepted) {
            bound(program, trait);
        }
        for (const trait of rejected) {
            bound(program, trait, new RegExp("inspect requires " + trait + " for " + message));
        }
    });
}

test("a result, an optional payload and invalid bound paths", () => {
    const program = generic("int32 | null");
    bound(program, "Identifiable", /for UInt32/, 1, []);
    bound(program, "Identifiable", /for Int32/, 0, [0, 0]);
    bound(program, "Movable", /has no such parameter/, 2, []);
    bound(program, "Movable", /has no such parameter/, 0, [1]);
    bound(program, "Movable", /has no such parameter/, 0, [0, 0, 1]);
});

function pair() {
    return checked(
        'import { Pair } from "edge"; export function run(): void { const pair = new Pair<int32, string>(); }',
        item(
            "Pair",
            "export declare class Pair<A, B>",
            {
                category: "owner",
                release: "platform",
                types: [
                    { takes: "any", storage: "absent" },
                    { takes: "any", storage: "absent" },
                ],
            },
            [{ id: "edge#Pair.constructor", native: "constructor", text: "constructor();", facts: facts() }],
        ),
    );
}

test("a native class needs a link and a bound must name a parameter of its declaration", () => {
    const program = pair(),
        options = select(program);
    assert.match(api.externals(program.program)[0].result.type, /^Pair\[Int32, String\]$/);
    link(options, "constructor", "Pair");
    emit(program, options, /No link for edge#Pair/);
    api.linkClass(options, "edge#Pair", "native", "Pair");
    api.linkBound(options, "edge#Pair", 2, "Copyable");
    emit(program, options, /Pair has no such parameter/);
});

function site(declaration, argument, factsOf = { escapes: "no" }) {
    const source = 'import { check } from "edge"; export function run(): void { check(' + argument + "); }";
    const program = checked(
        source,
        item("check", "export declare function check(value: " + declaration + "): void;", {
            ...facts(factsOf),
            fails: !!factsOf.calls,
            reenters: !!factsOf.calls,
        }),
    );
    return api.externals(program.program)[0].inputs[0].type;
}

test("native representations of arrays, runtime types, optionals and callback results", () => {
    assert.equal(site("int32[3]", "new int32[3]()"), "Array[Int32, 3]");
    assert.equal(site("string | null", "null"), "Optional[Pointer[String, ImmUnsafeAnyOrigin]]");
    assert.equal(site("Error", 'new Error("x")'), "Failure");
    const callback = { escapes: "no", calls: ["during"], accepts: "passes" };
    assert.equal(site("() => Task<int32>", "async (): Task<int32> => 1", callback), "");
    assert.equal(site("() => int32 | null", "(): int32 | null => 1", callback), "Callback");
    assert.equal(site("() => { n: int32 }", "(): { n: int32 } => ({n: 1})", callback), "");
    assert.equal(site("() => { n: int32 }[1]", "(): { n: int32 }[1] => [{n: 1}]", callback), "");
    assert.equal(
        site("(values: Slice<int32>) => int32", "(values: Slice<int32>): int32 => values[0]", callback),
        "Callback",
    );
});

test("a generic argument has one identity inside a task, a list and a fixed array", () => {
    const program = checked(
        [
            'import { fetch } from "edge";',
            "type A = { x: int32 }; type B = { y: uint32 };",
            "export function run(): Task<A[2][]> { return fetch<A, B>([], []); }",
        ].join("\n"),
        item("fetch", "export declare function fetch<T, U>(xs: T[], ys: U[]): Task<T[2][]>;", {
            ...facts(read, read),
            types: [{ takes: "any" }, { takes: "any" }],
        }),
    );
    const [site] = api.externals(program.program);
    const [xs, ys] = site.inputs.map(row => row.type);
    assert.match(xs, /^List\[@\d+\]$/);
    assert.match(ys, /^List\[@\d+\]$/);
    assert.notEqual(xs, ys);
    assert.equal(site.result.type, "Task[Array[" + xs + ", 2]]");
});

test("a list of platform owners must use ordered ends even without a Tsonic hook", () => {
    for (const spelling of ["Meter[]", "Meter[][]"]) {
        const program = checked(
            'import { Meter } from "edge"; export function run(rows: owned<' + spelling + ">): void {}",
            item("Meter", "export declare class Meter", { category: "owner", release: "platform" }, []),
        );
        const options = select(program);
        api.linkClass(options, "edge#Meter", "native", "Meter");
        const files = emit(program, options).files;
        const text = files.find(file => file.path.endsWith("/entry.mojo")).text;
        assert.doesNotMatch(text, /endvalue\(rows\^\)/);
        assert.match(files.map(file => file.text).join("\n"), /endvalue\(takefrom\(/);
    }
});

test("an optional record containing only a native handle ends as a whole at its checked release", () => {
    const program = checked(
        'import { Key } from "edge"; export class Box { key: Key; constructor(key: Key) { this.key = key; } } ' +
            "export function run(box: owned<Box | null>): void {}",
        item("Key", "export declare class Key implements Copy", { category: "handle", identity: true }, []),
    );
    const options = select(program);
    api.linkClass(options, "edge#Key", "native", "Key");
    const files = emit(program, options).files;
    const body = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(body, /endvalue\(box\^\)/);
    assert.match(body, /struct Box\(Movable\):/);
});

test("the native type's own declared traits participate in bounds", () => {
    const program = checked(
        'import { inspect, Key } from "edge"; export function run(): uint32 { return inspect<Key>([]); }',
        item("Key", "export declare class Key implements Copy", { category: "handle", identity: true }, []),
        item("inspect", "export declare function inspect<T>(items:T[]):uint32;", facts(read)),
    );
    for (const named of [false, true]) {
        const options = select(program);
        link(options, "inspect");
        api.linkClass(options, "edge#Key", "native", "Key");
        api.linkParameter(options, 0, 0, [0], "Identifiable");
        api.linkParameter(options, 0, 0, [0], "Drawable");
        if (named) {
            api.linkTrait(options, "edge#Key", "Drawable");
        }
        emit(program, options, named ? undefined : /requires Drawable for Key/);
    }
});

test("the class declaration locates an unsatisfied bound when no method is called", () => {
    const program = checked(
        'import { Holder } from "edge"; export function run(value: Holder<int32>): void {}',
        item(
            "Holder",
            "export declare class Holder<T>",
            { category: "owner", release: "platform", types: [{ takes: "any", storage: "absent" }] },
            [],
        ),
    );
    const options = select(program);
    api.linkClass(options, "edge#Holder", "native", "Holder");
    api.linkBound(options, "edge#Holder", 0, "Drawable");
    emit(program, options, /Holder requires Drawable for Int32/);
});

test("the device callback trait is required at the selected use", () => {
    const program = checked(
        'import { each, repeat } from "edge"; export function run(): void { each(i => { repeat(() => {}); }); }',
        item("each", "export declare function each(f: (i: uint32) => void): void;", {
            ...facts({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }),
            thread: "program",
        }),
        item("repeat", "export declare function repeat(f: owned<() => void>): void;", {
            ...facts({ escapes: "no", accepts: "native", keeps: true, calls: ["during"] }),
            device: true,
        }),
    );
    const options = select(program);
    link(options, "each");
    link(options, "repeat");
    const { diagnostic } = api.emitMojo(program, options);
    assert.equal(diagnostic.code, "MOJO_LINK");
    assert.match(diagnostic.message, /Missing device callback/);
    assert.ok(diagnostic.site);
    api.linkCallback(options, 0, "native", "Callback");
    emit(program, options);
});

test("a native callback input may have only one wrapper", () => {
    const callback = { escapes: "no", calls: ["during"], accepts: "passes" };
    const program = checked(
        'import { check } from "edge"; export function run(): void { check((): int32 => 1); }',
        item("check", "export declare function check(value: () => int32): void;", {
            ...facts(callback),
            fails: true,
            reenters: true,
        }),
    );
    const options = select(program);
    api.linkFunction(options, "edge#check", "native", "", "check");
    api.linkCallback(options, 0, "native", "Ticker");
    api.linkCallback(options, 0, "native", "Ticker");
    api.linkNeeds(options, true);
    emit(program, options, /Duplicate native callback input/);
});

test("mixed entry requests keep name order and reject a repeated id", () => {
    const program = checked("export function one(): int32 { return 1; } export function two(): int32 { return 2; }");
    const entries = api.programEntries(program.program);
    const options = api.createOptions();
    linkDriver(program.program, options);
    const second = entries.findIndex(row => row.name === "two");
    api.selectName(options, entries[second].root, "two");
    api.selectName(options, entries[second].root, "one");
    assert.deepEqual(
        emit(program, options).manifest.exports.map(row => row.name),
        ["two", "one"],
    );
    api.selectEntry(options, second);
    const { project, diagnostic } = api.emitMojo(program, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "MOJO_EXPORT");
    assert.match(diagnostic.message, /Several selected functions are exported as two/);
});

test("a repeated request names its position and root without blaming the exported source", () => {
    const direct = "export function open(): int32 { return 1; }";
    const alias = 'export type acquire = int32;\nexport { open as acquire } from "./lib";';
    const star = '\n\nexport * from "./lib";';
    for (const source of [alias, star]) {
        const program = checked(source, input("lib", direct));
        const [{ root, name }] = api.programEntries(program.program);
        for (const byId of [true, false]) {
            const options = api.createOptions();
            linkDriver(program.program, options);
            api.selectName(options, root, name);
            if (byId) {
                api.selectEntry(options, 0);
            } else {
                api.selectName(options, root, name);
            }
            const { project, diagnostic } = api.emitMojo(program, options);
            assert.equal(project, null);
            assert.equal(diagnostic.code, "MOJO_EXPORT");
            assert.equal(diagnostic.site, null);
            assert.match(diagnostic.message, /index 1 in entry\.ts/);
            assert.ok(diagnostic.message.endsWith(name));
        }
    }
});

test("unselected attributes do not constrain the selected symbols", () => {
    const program = checked(
        'attr(cname("main")); export function other(): int32 { return 1; } export function run(): int32 { return 2; }',
    );
    emit(program, select(program));
    assert.equal(api.emitMojo(program, select(program, "other")).diagnostic.code, "MOJO_ATTRIBUTE");
});

test("a selection index from outside the program must fit a uint32", () => {
    for (const index of [-1, 2 ** 32, 1.5]) {
        assert.throws(() => api.selectEntry(api.createOptions(), index), /Invalid position/);
    }
});

test("a described marker without a Mojo implementation is refused at its use", async () => {
    const { describedAttribute } = await shared("attributes.mjs");
    const { assembly: program } = describedAttribute(api);
    assert.ok(program);
    const { project, diagnostic } = api.emitMojo(program, select(program));
    assert.equal(project, null);
    assert.equal(diagnostic?.code, "MOJO_ATTRIBUTE");
    assert.equal(diagnostic.site.instance, "app");
    assert.equal(diagnostic.site.source, "entry");
    assert.equal(diagnostic.site.start, 88);
    assert.equal(
        diagnostic.message,
        "Mojo cannot apply mapping.Table to Point. This library marker has no Mojo implementation.",
    );
});

test("native attributes follow the declaration, including fields and a method", () => {
    const program = checked(
        [
            'attr(align(64), deprecated("Use Pair"), { value: deprecated("Use other"), get: inline });',
            "class Box { value: int32; constructor(value: int32) { this.value = value; } get(): int32 { return this.value; } }",
            "attr(inline);",
            'attr(cname("tsonic_echo"), deprecated("Use \\"identity\\""), { x: deprecated("first\\nsecond") });',
            "export function run(x: int32): int32 { const box = new Box(x); return box.get(); }",
        ].join("\n"),
    );
    const text = emit(program, select(program))
        .files.map(file => file.text)
        .join("\n");
    assert.match(text, /@deprecated\("Use Pair"\)\n@align\(64\)\nstruct Box/);
    assert.match(text, /# Deprecated "value" "Use other"\n +var value: Int32/);
    assert.match(text, /@always_inline\n +def get\(/);
    assert.match(text, /# Deprecated "x" "first\\nsecond"\n@deprecated\("Use \\"identity\\""\)/);
    assert.match(text, /@export\("tsonic_echo"\)\n@always_inline\ndef run\(x: Int32\) abi\(\.c\) -> Int32:/);
});

test("record deprecation stays with the alias and never spreads to an equal layout", () => {
    const source = [
        'attr(deprecated("Old type"), { value: deprecated("Old field") });',
        "type Old = { value: int32 };",
        "type Fresh = { value: int32 };",
        "export function run(x: Fresh): int32 { return x.value; }",
    ].join("\n");
    function output(source) {
        const program = checked(source);
        return emit(program, select(program))
            .files.map(file => file.text)
            .join("\n");
    }
    assert.doesNotMatch(output(source), /Old (type|field)/);
    const text = output(source.replace("x: Fresh", "x: Old"));
    assert.match(text, /# Deprecated "Old at entry:2:\d+" "Old type"/);
    assert.match(text, /# Deprecated "Old\.value at entry:2:\d+" "Old field"/);
    assert.doesNotMatch(text, /@deprecated/);
});

for (const [reason, marker, body] of [
    ["reserved symbol", 'cname("main")', "export function run():void {}"],
    ["non-scalar ABI", 'cname("read_text")', "export function run(x:string):string { return x; }"],
    ["escaping error", 'cname("fail")', 'export function run():void { throw new Error("failed"); }'],
    ["record alias", "align(64)", "type Pair = { x:int32 }; export function run(pair:Pair):int32 { return pair.x; }"],
]) {
    test("a Mojo attribute refusal names the marker site for " + reason, () => {
        const source = "attr(" + marker + ");\n" + body;
        const program = checked(source);
        const { project, diagnostic } = api.emitMojo(program, select(program));
        assert.equal(project, null);
        assert.equal(diagnostic?.code, "MOJO_ATTRIBUTE");
        assert.equal(diagnostic.site.start, source.indexOf(marker));
        assert.ok(diagnostic.message.includes("Mojo") && diagnostic.message.includes(marker.split("(")[0]));
    });
}

test("a union can store a field with a larger alignment than its words", () => {
    const program = checked(
        [
            "attr(align(64));",
            "class Cell { x:int32; constructor() { this.x=7; } }",
            "class Holder { cell:Cell; constructor() { this.cell=new Cell(); } }",
            "export function run(): Holder | int32 { return new Holder(); }",
        ].join("\n"),
    );
    const text = emit(program, select(program))
        .files.map(file => file.text)
        .join("\n");
    assert.match(text, /@align\(64\)/);
    assert.match(text, /Optional\[(?:\w+\[)?Holder\]/);
});

test("native sites distinguish a static member from a constructor independently of link ids", () => {
    const rules = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const box = item("Box", "export declare class Box", { category: "owner", release: "platform" }, [
        { id: "opaque1", native: "constructor", text: "constructor();", facts: rules },
        { id: "opaque2", native: "make", text: "static make(): Box;", facts: rules },
        { id: "opaque3", native: "size", text: "size(): int32;", facts: { ...rules, receiver: { escapes: "no" } } },
    ]);
    box.id = "opaque0";
    const program = checked(
        `import { Box } from "edge";
export function run(): int32 { const b = new Box(); return Box.make().size(); }`,
        box,
    );
    assert.deepEqual(
        api
            .externals(program.program)
            .filter(s => s.declaringClass === "Box")
            .map(s => [s.declaringClass, s.constructs, s.method]),
        [
            ["Box", true, false],
            ["Box", false, false],
            ["Box", false, true],
        ],
    );
});

test("structural names survive adding an earlier entry and selecting a subset", () => {
    const text = [
        "export type Row = { grams: uint32 };",
        "export type Second = Row;",
        "export function weigh(): Row { return { grams: 3 }; }",
        "export function pair(): { cost: uint32, item: Row } { return { cost: 4, item: weigh() }; }",
        "export function maybe(): Row | boolean { return false; }",
    ].join("\n");
    const projects = [text, "export function extra(): { x: boolean } { return { x: true }; }\n" + text].map(source => {
        const program = checked(source);
        const options = api.createOptions();
        linkDriver(program.program, options);
        api.programEntries(program.program).forEach((_, i) => api.selectEntry(options, i));
        const { manifest } = emit(program, options);
        const only = emit(program, select(program, "pair")).manifest.types;
        assert.equal(only.length, 2);
        const row = only.find(type => type.name === "Row");
        assert.equal(row.module, "tsonic_program.app.entry");
        assert.deepEqual(row.aliases, ["Second"]);
        assert.deepEqual(row.parts, ["grams: uint32"]);
        assert.match(row.origin, /^entry:/);
        assert.equal(row.extended, false);
        const pair = only.find(type => type !== row);
        assert.equal(pair.name, "RecordCostItem");
        assert.equal(pair.module, "tsonic_types");
        assert.equal(pair.origin, null);
        const union = manifest.types.find(type => type.kind === "Union");
        assert.match(union.name, /^(?:BooleanOrRow|RowOrBoolean)$/);
        assert.ok(manifest.types.some(type => type.name === pair.name));
        return [pair.name, union.name];
    });
    assert.deepEqual(projects[0], projects[1]);
});

test("a unit step becomes a range only with an isolated counter and stable bound", () => {
    const program = checked(`
        export function run(count: int32): int32 {
            let sum: int32 = 0;
            for (let i: int32 = 0; i < count; i += 1) {
                sum += i;
            }
            let bound: int32 = count;
            for (let j: int32 = 0; j < bound; j += 1) {
                bound -= 1;
            }
            for (let k: int32 = 0; k < count; k += 1) {
                k += 1;
            }
            return sum + bound;
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /for i in range\(count\):/);
    assert.match(text, /while j < bound:/);
    assert.match(text, /while k < count:/);
    assert.doesNotMatch(text, /var i:|i \+=|[a-z]_[0-9a-f]{8}\b/);
});

test("a recursive component cannot embed its own frame", () => {
    const program = checked(`
        export async function run(n: int32): Task<int32> {
            if (n <= 0) return 1;
            return await run(n - 1);
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.doesNotMatch(text, /Space\[RunFrame/);
});

test("a constant switch matches the subject directly and retains all labels in source order", () => {
    const arms = Array.from({ length: 24 }, (_, i) => "case " + i + ": return " + (24 - i) + ";").join("\n");
    const program = checked(
        "export function run(key: int32): int32 { switch (key) {" + arms + "default: return -1; } }",
    );
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /^    match key:$/m);
    assert.deepEqual(
        [...text.matchAll(/^        case (\d+|_):$/gm)].map(match => match[1]),
        [...Array.from({ length: 24 }, (_, i) => String(i)), "_"],
    );
});

test("an owned optional text materializes a named constant as String", () => {
    const program = checked(
        'const reason = "absent"; export function run(ok: boolean): string | null { return ok ? reason : null; }',
    );
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /String\(reason\)/);
    assert.doesNotMatch(code, /reason\.copy\(\)/);
});

test("an optional that stays live across a coalescing read gives the owned join a copy", () => {
    const program = checked(
        "export function run(local: string | null, other: string | null): string | null { const chosen = local ?? other; if (local === null) { return null; } return chosen; }",
    );
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /if local is not None:\s+\w+ = copymaybe\(local\)/);
});

test("leading and trailing author comments stay with the emitted declarations and control flow", () => {
    const program = checked(`/** Offset of the first row. */
const offset: int32 = 3;
/** Read a row.
 * Empty rows give zero.
 */
export function run(size: int32): int32 {
    // Exclude empty rows.
    if (size === 0) {
        // Keep the guard.
        return 0; // Empty.
    }
    return size + offset; // The next row.
}`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /# Offset of the first row\.\ncomptime offset/);
    assert.match(code, /# Read a row\.\n# Empty rows give zero\.\ndef run\(/);
    assert.match(
        code,
        /    # Exclude empty rows\.\n    if [^\n]+:\n        # Keep the guard\.\n        return [^\n]+  # Empty\./,
    );
    assert.match(code, /    return [^\n]+  # The next row\./);
});

test("class, field, constructor and method comments follow the selected members", () => {
    const program = checked(`/** A box. */
class Box {
    // Current value.
    value: int32;
    /** Start here. */
    constructor(value: int32) { this.value = value; }
    // Read once.
    get(): int32 { return this.value; }
}
export function run(value: int32): int32 { const box = new Box(value); return box.get(); }`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /# A box\.\nstruct Box/);
    assert.match(code, /    # Current value\.\n    var value:/);
    assert.match(code, /    # Start here\.\n    def __init__\(/);
    assert.match(code, /    # Read once\.\n    def get\(/);
});

test("a direct local and a field grow in place when the only replacement is installation", () => {
    const program = checked(`class Writer {
        output: string;
        constructor() { this.output = ""; }
        put(this: mut<Writer>, piece: string): void { this.output += piece; }
    }
    export function run(piece: string): string {
        let writer = new Writer();
        let output = "";
        output += piece;
        writer.put(output);
        return writer.output;
    }`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /\n    output\.write\(piece\)/);
    assert.match(code, /\n        self\.output\.write\(piece\)/);
    assert.doesNotMatch(code, /var \w+: String = (?:self\.)?output(?:\.copy\(\))?\n/);
    assert.doesNotMatch(code, /exchangeplace\(/);
});

test("an interface read view declares the mutable origin of its receiver's content", () => {
    const program = checked(`interface Reader { read(): int32; }
class Cell { value: int32; constructor(value: int32) { this.value = value; } }
class Source implements Reader {
    private cell: mut<Cell, cell>;
    constructor(cell: mut<Cell>) { this.cell = cell; }
    read(): int32 { return this.cell.value; }
}
function fetch(reader: Reader): int32 { return reader.read(); }
export function run(value: int32): int32 { let cell = new Cell(value); const source = new Source(cell); return fetch(source); }`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /struct Reader\[origin_r: ImmOrigin, origin_m: MutOrigin\]/);
    assert.match(code, /reader: Reader\[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin\]/);
    assert.match(code, /Reader\[ImmUnsafeAnyOrigin, MutUnsafeAnyOrigin\]\(lend\(/);
});

test("optionals from separate calls keep their calls before the native conjunction", () => {
    const program = checked(`function find(value: int32): int32 | null { return value < 0 ? null : value; }
export function run(a: int32, b: int32): int32 {
    const start = find(a);
    const end = find(b);
    if (start !== null && end !== null) { return start + end; }
    return -1;
}`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(
        code,
        /var start: [^\n]+ = find\(a\)\n    var end: [^\n]+ = find\(b\)\n    if start is not None and end is not None:/,
    );
});

test("a compound update can reuse a private local across a call but saves a borrowed place", () => {
    const program = checked(`function measure(value: int32): int32 { return value; }
export function run(initial: int32, other: mut<int32>): int32 {
    let count = initial;
    count += measure(initial);
    other += measure(initial);
    return count;
}`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /count \+= measure\(initial\)/);
    assert.doesNotMatch(code, /other \+= measure\(initial\)/);
    assert.match(code, / = other\n[^]*measure\(initial\)/);
});

test("a proved counter stays stable for a masked subscript in its loop body", () => {
    const program = checked(`
        export function run(count: uint32): uint32 {
            const lines = ["a", "b", "c", "d"];
            let total: uint32 = 0;
            for (let i: uint32 = 0; i < count; i += 1) {
                const line: borrow<string> = lines[i & 3];
                if (line === "a") { total += 1; }
            }
            return total;
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /for i in range\(count\):\s+ref line = lines\[i & 3\]/);
    assert.doesNotMatch(text, /checkindex|checkedelement/);
});

test("a traversal borrows the selected union element before advancing", () => {
    const program = checked(`
        class First { text: string; constructor(text: string) { this.text = text; } }
        class Second { flag: boolean; constructor(flag: boolean) { this.flag = flag; } }
        type Item = First | Second;
        export function run(items: Item[]): int32 {
            let count: int32 = 0;
            for (const item of items) {
                if (is<First>(item)) { count += 1; }
            }
            return count;
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /var item: \w+Read\[ImmUnsafeAnyOrigin\] = \w+\[(\w+)\]\.lent\(\)\s+\1 \+= 1/);
});

test("read union fields, elements and call results remain with the source when the result changes width", () => {
    const program = checked(`
class A implements Copy { readonly text: string; constructor(text: string) { this.text = text; } }
class B implements Copy { readonly text: string; constructor(text: string) { this.text = text; } }
type Token = A | B;
class Box { current: Token | null; constructor(token: Token) { this.current = token; } }
function tap(value: Token | null): boolean { return value !== null; }
function check(box: Box): boolean {
    const prior: borrow<Token | null> = box.current;
    if (prior !== null) { return tap(prior); }
    return false;
}
function field(row: Box): Token {
    if (row.current === null) throw new Error("empty");
    return row.current;
}
function element(items: (Token | null)[]): Token {
    if (items[0] === null) throw new Error("empty");
    return items[0];
}
function source(items: Token[]): borrow<Token, items> { return items[0]; }
function first(items: Token[]): Token | null { return source(items); }
export function run(text: string): boolean {
    const row = new Box(new A(text));
    const items: (Token | null)[] = [new A(text)];
    const tokens: Token[] = [new B(text)];
    return check(row) && is<A>(field(row)) && is<A>(element(items)) && first(tokens) !== null;
}`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.doesNotMatch(code, /row\.current\^|takefrom\((?:items\[|source\()/);
    assert.match(code, /source\(items\)\[\]\.copy\(\)/);
    const check = code.slice(code.indexOf("def check("), code.indexOf("def field("));
    assert.match(check, /ref prior = box\.current/);
    assert.match(check, /var loan: AOrBOrAbsenceRead\[.*\] = prior\.lent\(\)/);
    assert.match(check, /TokenRead\[.*?\]\(loan\.payload\[Pointer\[A,/);
    assert.match(check, /AOrBOrAbsenceRead\[.*?\]\(loan_1\.payload\[Pointer\[B,/);
    assert.doesNotMatch(check, /loan(?:_1)?\.(?:tag|item_)/);
    assert.doesNotMatch(check, /\.copied\(\)|present\(|prior\^/);
});

test("a class used through its source constructor and field reads needs no whole-record helpers", () => {
    const program = checked(`class Label {
        text: string;
        constructor(text: string) { this.text = text; }
    }
    export function run(text: string): boolean {
        const label = new Label(text);
        return label.text === text;
    }`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /struct Label/);
    assert.doesNotMatch(code, /def unpack\(|Which\[/);
});

test("author labels belong to native loops through counting and traversal", () => {
    const program = checked(`export function run(count: int32, rows: int32[]): int32 {
        let total: int32 = 0;
        outer: for (let i: int32 = 0; i < count; i += 1) {
            values: for (const row of rows) {
                if (row === i) break outer;
                total += row;
            }
        }
        return total;
    }`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(code, /# outer:\n +(?:for|while) /);
    assert.match(code, /# values:\n +(?:for|while) /);
});

test("successive tests of a narrowed union read inspect one stable tag", () => {
    const program = checked(`
class A { text: string; constructor(text: string) { this.text = text; } }
class B { text: string; constructor(text: string) { this.text = text; } }
class C { text: string; constructor(text: string) { this.text = text; } }
class D { text: string; constructor(text: string) { this.text = text; } }
type Item = A | B | C | D;
export function run(value: Item): int32 {
    if (is<A>(value)) return 1;
    if (is<B>(value)) return 2;
    if (is<C>(value)) return 3;
    return 4;
}`);
    const code = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(code.match(/if value\.payload\.isa\[Pointer\[[ABC], ImmUnsafeAnyOrigin\]\]\(\)/g)?.length, 3);
    assert.doesNotMatch(code, /\)\.tag == /);
});

test("union names keep aliases and distinguish colliding arms and common prefixes", () => {
    const program = checked(`class Box<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}
class BoxInt32 {
    code: int32;
    constructor() { this.code = 2; }
}
class A {}
class B {}
class C {}
class D {}
class E {}
export type Answer = Box<int32> | BoxInt32;
export function answer(choose: boolean): Answer {
    if (choose) { return new Box<int32>(1); }
    return new BoxInt32();
}
export function first(): A | B | C | D { return new A(); }
export function second(): A | B | C | E { return new B(); }`);
    const options = api.createOptions();
    api.programEntries(program.program).forEach((_, i) => api.selectEntry(options, i));
    const project = emit(program, options);
    const code = project.files.map(file => file.text).join("\n");
    const unions = project.manifest.types.filter(type => type.kind === "Union");
    assert.equal(unions.length, 3);
    assert.ok(unions.some(type => type.name === "Answer"));
    const anonymous = unions.filter(type => type.name !== "Answer");
    assert.equal(new Set(anonymous.map(type => type.name)).size, 2);
    for (const type of anonymous) {
        assert.match(type.name, /^[A-E]Or[A-E]Or[A-E]OrMore(?:_\d+)?$/);
    }
    assert.match(code, /item_box_int32: Optional/);
    assert.match(code, /item_box_int32_\d+: Optional/);
    assert.doesNotMatch(code, /\b(?:Union|item|take)_\d+\b/);
});

test("a file displaced by a package respects authored siblings and re-exports", () => {
    const program = checked(
        [
            'export { run } from "./ast";',
            'export { child } from "./ast/node";',
            'export { other } from "./astModule";',
        ].join("\n"),
        input("ast", 'import { child } from "./ast/node"; export function run(): int32 { return child(); }'),
        input("ast/node", "export function child(): int32 { return 1; }"),
        input("astModule", "export function other(): int32 { return 2; }"),
    );
    const options = api.createOptions();
    api.programEntries(program.program).forEach((_, i) => api.selectEntry(options, i));
    const { files } = emit(program, options);
    const outputOf = name => files.find(file => file.path === "tsonic_program/app/" + name + ".mojo")?.text;
    assert.match(outputOf("ast_file"), /^def run\(/m);
    assert.match(outputOf("ast_file"), /^from tsonic_program\.app\.ast\.node import child/m);
    assert.match(outputOf("ast/node"), /^def child\(/m);
    assert.match(outputOf("ast_module"), /^def other\(/m);
});

test("the authored local imports of a type, constant and function name the selected bindings", () => {
    const program = checked(
        `import { Cell as Slot, seed as initial, make as create } from "./cells";
export function run(): int32 {
    const cell: Slot = create(initial);
    return cell.value;
}`,
        input(
            "cells",
            `export const seed: int32 = 3;
export class Cell {
    value: int32;
    constructor(value: int32) { this.value = value; }
}
export function make(value: int32): Cell { return new Cell(value); }`,
        ),
    );
    const { files } = emit(program, select(program));
    const code = files.find(file => /^def run\(/m.test(file.text)).text;
    assert.match(code, /make as create/);
    assert.match(code, /create\(/);
    assert.match(code, /Cell as Slot/);
    assert.match(code, /seed as initial/);
    const argument = code.match(/create\((\w+)\)/)?.[1];
    assert.ok(argument);
    if (argument !== "initial") {
        assert.match(code, new RegExp(`var ${argument}(?:: Int32)? = initial\\n`));
    }
});

test("a public style collision names both declarations and is absent with source spelling", () => {
    for (const styled of [true, false]) {
        const program = checked(`export function userId(): int32 { return 1; }
export function user_id(): int32 { return 2; }`);
        const options = api.createOptions();
        api.programEntries(program.program).forEach((_, index) => api.selectEntry(options, index));
        if (!styled) {
            options.styleNames = false;
        }
        const { project, diagnostic } = api.emitMojo(program, options);
        if (styled) {
            assert.equal(diagnostic?.code, "MOJO_EXPORT");
            assert.match(diagnostic.message, /\buserId\b/);
            assert.match(diagnostic.message, /\buser_id\b/);
            assert.equal(project, null);
        } else {
            assert.equal(diagnostic, null);
            assert.deepEqual(project.manifest.exports.map(entry => entry.symbol).sort(), ["userId", "user_id"]);
        }
    }
});
