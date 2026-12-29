import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";

const shared = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { build, outcomeOf } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

function input(module, text, declarations = {}) {
    const named = Object.entries(declarations).map(([name, facts]) => ({ name, facts, id: module + "#" + name }));
    const path = module + ".ts";
    return {
        instance: "app",
        module,
        logical: path,
        path,
        text,
        bytes: Buffer.from(text),
        ...(named.length ? { named } : {}),
    };
}

function checked(text, ...files) {
    const source = {
        modules: [input("entry", text), ...files],
        roots: [["app", "entry"]],
        library: true,
        maps: [],
        limits,
    };
    const result = api.checkSource(build(api, source));
    if (!result.program) {
        throw Error(JSON.stringify(outcomeOf(api, result)).slice(0, 500));
    }
    return result.program;
}

function select(program, name = "run") {
    const options = api.createOptions();
    const position = api.programEntries(program).findIndex(row => row.name === name);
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
        "export function run(xs: int32[], i: uint32): int32 { return unsafe(() => xs[i]) + xs[i]; }",
    );
    const options = select(program);
    assert.equal(options.test, false);
    for (const mode of [false, true, false]) {
        options.test = mode;
        const code = emit(program, options).files.find(file => file.path.endsWith("/entry.mojo")).text;
        assert.equal(code.match(/acknowledgedindex\(/g)?.length ?? 0, mode ? 0 : 1);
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

test("a conditional prefix keeps the old value until the selected suffix is ready", () => {
    const source = [
        "export function run(p: boolean, n: int32, x: string): string {",
        '    let s = "a"; s = p ? s + x : "b";',
        "    let xs: int32[] = []; xs = [...xs, n];",
        '    if (xs[0] === n) return s; return "";',
        "}",
    ].join("\n");
    const program = checked(source);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /s \+= /);
    assert.match(text, /beginsuffix\(/);
    assert.match(text, /appendlist\(xs, /);
    assert.doesNotMatch(text, /appendcopied\(|piece\(s\), piece\(x\)/);
});

test("the resume number is reset only for a later test", () => {
    function resets(body) {
        const program = checked(`async function tick(): Task<void> {}
export async function run(early: boolean): Task<void> { ${body} }`);
        const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
        assert.match(text, /if resume == 1:/);
        return (text.match(/^\s*resume = 0$/gm) ?? []).length;
    }
    assert.equal(resets("await tick();"), 0);
    assert.equal(resets("await tick(); await tick();"), 1);
    assert.equal(resets("try { await tick(); } finally { }"), 0);
    const loop = "for (let i: int32 = 0; i < 2; i += 1) { await tick(); }";
    assert.equal(resets(loop), 1);
    // The completed iteration already cleared resume for the next test and for loop exit.
    assert.equal(resets(loop + " await tick();"), 1);
    assert.equal(resets("if (early) { await tick(); return; } await tick();"), 0);
    assert.equal(resets('try { await tick(); if (early) throw new Error("x"); } catch { await tick(); }'), 1);
});

function facts(...inputs) {
    return { fails: false, thread: "any", requires: "nothing", inputs };
}
const read = { escapes: "no", calls: [] };
function link(options, name, owner = "") {
    api.linkFunction(options, "edge#" + (owner ? owner + "." : "") + name, "native", owner, name);
    api.linkNeeds(options, false, false, "");
}

test("selected entries omit unrelated native and local function values", () => {
    const program = checked(
        [
            'import { tick } from "./edge";',
            "function two(): int32 { return 2; }",
            "export function local(): () => int32 { return two; }",
            "export function other(): () => int32 { return tick; }",
            "export function run(): int32 { return 1; }",
        ].join("\n"),
        input("edge", "export declare function tick(): int32;", { tick: facts() }),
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
        ["a_b/c", "a_b_1", "a_b_2"].map(name => "tsonic_program/app/" + name + ".mojo"),
    );
});

function generic(type, preface = "") {
    return checked(
        [
            'import { inspect } from "./edge";',
            preface,
            "export function run(): uint32 { return inspect<" + type + ">([]); }",
        ].join("\n"),
        input("edge", "export declare function inspect<T>(items: T[]): uint32;", { inspect: facts(read) }),
    );
}

function bound(program, trait, expected, position = 0, path = [0]) {
    const options = select(program);
    link(options, "inspect");
    api.linkParameter(options, 0, position, path, trait);
    emit(program, options, expected);
}

const point = "class Point { x: int32; constructor(x: int32) { this.x = x; } }";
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
    ["Point", point, ["Copyable"], ["ImplicitlyCopyable", "Identifiable"], "Point"],
    ["{ x: string }", "", [], ["Identifiable"], "a type of the program"],
    ["Error", "", [], ["Identifiable"], "Failure"],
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
        'import { Pair } from "./edge"; export function run(): void { const pair = new Pair<int32, string>(); }',
        input("edge", "export declare class Pair<A, B> { private first: A[]; private second: B[]; constructor(); }", {
            Pair: { category: "owner", release: "platform", types: [{ takes: "any" }, { takes: "any" }] },
            "Pair.constructor": facts(),
        }),
    );
}

test("a native class needs a link and a bound must name a parameter of its declaration", () => {
    const program = pair(),
        options = select(program);
    assert.match(api.externals(program)[0].result.type, /^Pair\[Int32, String\]$/);
    link(options, "constructor", "Pair");
    emit(program, options, /No link for edge#Pair/);
    api.linkClass(options, "edge#Pair", "native", "Pair");
    api.linkBound(options, "edge#Pair", 2, "Copyable");
    emit(program, options, /Pair has no such parameter/);
});

function site(declaration, argument, factsOf = { escapes: "no" }) {
    const source = 'import { check } from "./edge"; export function run(): void { check(' + argument + "); }";
    const program = checked(
        source,
        input("edge", "export declare function check(value: " + declaration + "): void;", {
            check: { ...facts(factsOf), fails: !!factsOf.calls, reenters: !!factsOf.calls },
        }),
    );
    return api.externals(program)[0].inputs[0].type;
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
            'import { fetch } from "./edge";',
            "type A = { x: int32 }; type B = { y: uint32 };",
            "export function run(): Task<A[2][]> { return fetch<A, B>([], []); }",
        ].join("\n"),
        input("edge", "export declare function fetch<T, U>(xs: T[], ys: U[]): Task<T[2][]>;", {
            fetch: { ...facts(read, read), types: [{ takes: "any" }, { takes: "any" }] },
        }),
    );
    const [site] = api.externals(program);
    const [xs, ys] = site.inputs.map(row => row.type);
    assert.match(xs, /^List\[Argument\d+\]$/);
    assert.match(ys, /^List\[Argument\d+\]$/);
    assert.notEqual(xs, ys);
    assert.equal(site.result.type, "Pending[Array[" + xs + ", 2]]");
});

test("a list of platform owners must use ordered ends even without a Tsonic hook", () => {
    for (const spelling of ["Meter[]", "Meter[][]"]) {
        const program = checked(
            'import { Meter } from "./edge"; export function run(rows: owned<' + spelling + ">): void {}",
            input("edge", "export declare class Meter {}", { Meter: { category: "owner", release: "platform" } }),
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
        'import { Key } from "./edge"; export class Box { key: Key; constructor(key: Key) { this.key = key; } } ' +
            "export function run(box: owned<Box | null>): void {}",
        input("edge", "export declare class Key implements Copy {}", { Key: { category: "handle", identity: true } }),
    );
    const options = select(program);
    api.linkClass(options, "edge#Key", "native", "Key");
    const files = emit(program, options).files;
    const body = files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(body, /endvalue\(box\^\)/);
    assert.match(body, /struct Box\(Movable\):/);
});

test("an owner with only native storage remaining is reclaimed once at a wait or at the shared exit", () => {
    const program = checked(
        'import { Key } from "./edge"; class Box { key: Key; constructor(key: Key) { this.key = key; } } ' +
            "async function tick(): Task<void> {} " +
            "export async function run(key: Key, pause: boolean): Task<void> { const box = new Box(key); if (pause) await tick(); }",
        input("edge", "export declare class Key implements Copy {}", { Key: { category: "handle", identity: true } }),
    );
    const options = select(program);
    api.linkClass(options, "edge#Key", "native", "Key");
    const text = emit(program, options).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /var box: Keep\[Box\] = Keep\[Box\]\(\)/);
    assert.doesNotMatch(text, /box\.take\(\)/);
    assert.match(text, /box\.empty\(\)/);
});

test("closing inside a try shares the remaining sequence ends and escapes the local handler", () => {
    const params = Array.from({ length: 7 }, (_, i) => "x" + i + ": owned<Sequence<int32>>");
    const program = checked(
        [
            'async function tick(): Task<void> { throw new Error("caught"); }',
            "export async function run(" + params.join(", ") + "): Task<void> {",
            '    try { await tick(); } catch (e) { if (e.message === "caught") return; }',
            "}",
        ].join("\n"),
    );
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    const closing = text.split("if frame.base.head.closing:")[1].split("return stepends")[0];
    for (let i = 0; i < params.length; i += 1) {
        assert.equal(closing.split("frame.x" + i + ".take().release(loop)").length - 1, 1);
    }
    assert.match(closing, /leaving = True\s+raise /);
});

test("a conditional move cannot leave a plain end reading an empty cell on resume", () => {
    const program = checked(
        'import { Key } from "./edge"; class Box { key: Key; constructor(key: Key) { this.key = key; } } ' +
            "async function tick(): Task<void> {} function use(box: owned<Box>): void {} " +
            "export async function run(key: Key, transfer: boolean): Task<void> { " +
            "const box = new Box(key); if (transfer) use(move(box)); await tick(); }",
        input("edge", "export declare class Key implements Copy {}", { Key: { category: "handle", identity: true } }),
    );
    const options = select(program);
    api.linkClass(options, "edge#Key", "native", "Key");
    const text = emit(program, options).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.match(text, /var box: Keep\[Box\] = Keep\[Box\]\(\)/);
    assert.equal(text.match(/box\.take\(\)/g)?.length, 1);
    assert.match(text, /use\(box\.take\(\)\)/);
    assert.match(text, /box\.empty\(\)/);
});

test("a frame releases storage at the pause that no longer needs its occupant", () => {
    const program = checked(
        'import { Key } from "./edge"; class Box { key: Key; constructor(key: Key) { this.key = key; } } ' +
            "async function tick(): Task<void> {} " +
            "export async function run(key: owned<Key>): Task<void> { const box = new Box(key); await tick(); " +
            "if (box.key === key) await tick(); }",
        input("edge", "export declare class Key implements Copy {}", { Key: { category: "handle", identity: true } }),
    );
    const options = select(program);
    api.linkClass(options, "edge#Key", "native", "Key");
    const text = emit(program, options).files.find(file => file.path.endsWith("/entry.mojo")).text;
    const waits = Array.from(text.matchAll(/if waits\(frame\.base\.head, \d+\):([\s\S]*?)return stepwaits/g));
    assert.equal(waits.length, 2, text);
    assert.doesNotMatch(waits[0][1], /frame\.box\.empty\(\)/);
    assert.match(waits[1][1], /frame\.box\.empty\(\)/);
});

test("the native type's own declared traits participate in bounds", () => {
    const program = checked(
        'import { inspect, Key } from "./edge"; export function run(): uint32 { return inspect<Key>([]); }',
        input(
            "edge",
            "export declare class Key implements Copy {} export declare function inspect<T>(items: T[]): uint32;",
            { Key: { category: "handle", identity: true }, inspect: facts(read) },
        ),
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
        'import { Holder } from "./edge"; export function run(value: Holder<int32>): void {}',
        input("edge", "export declare class Holder<T> { private values: T[]; }", {
            Holder: { category: "owner", release: "platform", types: [{ takes: "any" }] },
        }),
    );
    const options = select(program);
    api.linkClass(options, "edge#Holder", "native", "Holder");
    api.linkBound(options, "edge#Holder", 0, "Drawable");
    emit(program, options, /Holder requires Drawable for Int32/);
});

test("the device callback trait is required at the selected use", () => {
    const program = checked(
        'import { each, repeat } from "./edge"; export function run(): void { each(i => { repeat(() => {}); }); }',
        input(
            "edge",
            "export declare function each(f: (i: uint32) => void): void; export declare function repeat(f: owned<() => void>): void;",
            {
                each: {
                    ...facts({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }),
                    thread: "program",
                },
                repeat: {
                    ...facts({ escapes: "no", accepts: "native", keeps: true, calls: ["during"] }),
                    device: true,
                },
            },
        ),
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
        'import { check } from "./edge"; export function run(): void { check((): int32 => 1); }',
        input("edge", "export declare function check(value: () => int32): void;", {
            check: { ...facts(callback), fails: true, reenters: true },
        }),
    );
    const options = select(program);
    api.linkFunction(options, "edge#check", "native", "", "check");
    api.linkCallback(options, 0, "native", "Ticker");
    api.linkCallback(options, 0, "native", "Ticker");
    api.linkNeeds(options, true, false, "");
    emit(program, options, /Duplicate native callback input/);
});

test("mixed entry requests keep name order and reject a repeated id", () => {
    const program = checked("export function one(): int32 { return 1; } export function two(): int32 { return 2; }");
    const entries = api.programEntries(program);
    const options = api.createOptions();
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
        const [{ root, name }] = api.programEntries(program);
        for (const byId of [true, false]) {
            const options = api.createOptions();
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
    const { program } = describedAttribute(api);
    assert.ok(program);
    const { project, diagnostic } = api.emitMojo(program, select(program));
    assert.equal(project, null);
    assert.equal(diagnostic?.code, "MOJO_ATTRIBUTE");
    assert.equal(diagnostic.site.instance, "app");
    assert.equal(diagnostic.site.source, "entry");
    assert.equal(diagnostic.site.start, 48);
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
    assert.match(text, /@always_inline\ndef get\(/);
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
    assert.match(text, /# Deprecated "Old at entry\.ts:2:\d+" "Old type"/);
    assert.match(text, /# Deprecated "Old\.value at entry\.ts:2:\d+" "Old field"/);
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
    assert.match(text, /unionwords\[/);
});

test("native sites distinguish a static member from a constructor independently of link ids", () => {
    const rules = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const file = input("native", "export declare class Box { constructor(); static make(): Box; size(): int32; }", {
        Box: { category: "owner", release: "platform" },
        "Box.constructor": rules,
        "Box.make": rules,
        "Box.size": { ...rules, receiver: { escapes: "no" } },
    });
    file.named.forEach((item, i) => {
        item.id = "opaque" + i;
    });
    const program = checked(
        `import { Box } from "./native.js";
export function run(): int32 { const b = new Box(); return Box.make().size(); }`,
        file,
    );
    assert.deepEqual(
        api.externals(program).map(s => [s.declaringClass, s.constructs, s.method]),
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
        api.programEntries(program).forEach((_, i) => api.selectEntry(options, i));
        const { manifest } = emit(program, options);
        const only = emit(program, select(program, "pair")).manifest.types;
        assert.equal(only.length, 2);
        const row = only.find(type => type.name === "Row");
        assert.equal(row.module, "tsonic_types");
        assert.deepEqual(row.aliases, ["Second"]);
        assert.deepEqual(row.parts, ["grams: uint32"]);
        assert.match(row.origin, /entry.ts:/);
        assert.equal(row.extended, false);
        const pair = only.find(type => type !== row);
        assert.match(pair.name, /^Record_[0-9a-f]{8}$/);
        assert.equal(pair.origin, null);
        const union = manifest.types.find(type => type.kind === "Union");
        assert.match(union.name, /^Union_[0-9a-f]{8}$/);
        assert.ok(manifest.types.some(type => type.name === pair.name));
        return [pair.name, union.name];
    });
    assert.deepEqual(projects[0], projects[1]);
});

test("a guard and its mutex share one gate even when only the guard is exposed", async () => {
    const { compileClient, targetInputs } = await import("@tsonic/host/build");
    const unit = await compileClient("test/architecture/gates.tsonic.ts", { contracts: targetInputs(".").contracts });
    assert.equal(unit.gateSpellings(), true);
    for (const external of [false, true]) {
        const input = external ? "m:Mutex<int32>" : "";
        const create = external ? "" : "const m = new Mutex<int32>(12);";
        const program = checked(
            `export function run(${input}):int32 { ${create} using g = m.lock(); return g.value; }`,
        );
        const source = emit(program, select(program))
            .files.map(file => file.text)
            .join("\n");
        assert.match(source, external ? /Mutex\[Int32, True\]/ : /Mutex\[Int32, False\]/);
    }
});

test("a contained call reuses one frame slot only after the previous result is taken", () => {
    const program = checked(`
        async function one(i: int32): Task<int32> { return i + 1; }
        export async function run(n: int32): Task<int32> {
            let total: int32 = 0;
            for (let i: int32 = 0; i < n; i += 1) total += await one(i);
            return total;
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(text.match(/var \w+: Space\[one_frame/g)?.length, 1);
    assert.match(text, /one\([^\n]*framecell\(frame\./);
});

test("a frame that survives another wait or escapes a loop is independent", () => {
    const program = checked(`
        async function one(i: int32): Task<int32> { return i; }
        export async function run(n: int32): Task<int32> {
            let rows: Task<int32>[] = [];
            for (let i: int32 = 0; i < n; i += 1) rows.add(one(i));
            const earlier = one(n);
            const later = await one(n);
            return later + await move(earlier);
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(text.match(/one\([^\n]*framecell\(/g)?.length, 1);
    assert.equal(text.match(/var \w+: Space\[one_frame/g)?.length, 1);
});

test("a recursive component cannot embed its own frame", () => {
    const program = checked(`
        export async function run(n: int32): Task<int32> {
            if (n <= 0) return 1;
            return await run(n - 1);
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.doesNotMatch(text, /Space\[run_frame/);
});

test("the frame cell of a synchronous caller lives through release and failure", () => {
    const program = checked(`
        async function one(n: int32): Task<int32> { return n; }
        export function run(n: int32): int32 {
            const work = one(n);
            if (n < 0) throw new Error("negative");
            return n;
        }
    `);
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    const cell = text.match(/var (\w+): Space\[one_frame/);
    assert.ok(cell);
    assert.ok(text.includes("finally:\n        _ = " + cell[1] + "^"));
});

test("a comparison written into the next test stays in a flat switch", () => {
    const arms = Array.from({ length: 24 }, (_, i) => "case " + i + ": return " + (24 - i) + ";").join("\n");
    const program = checked(
        "export function run(key: int32): int32 { switch (key) {" + arms + "default: return -1; } }",
    );
    const text = emit(program, select(program)).files.find(file => file.path.endsWith("/entry.mojo")).text;
    assert.equal(text.match(/^    elif /gm)?.length, 23);
});
