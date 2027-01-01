import { caseApi } from "../support/adapter.mjs";
import { emitClient, emitUniform } from "../support/boundary/frame.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { emit, shared, sourceProject } from "../support/adapter.mjs";

const { build } = await shared("current.mjs");
const { limits, projectOf } = await shared("read.mjs");

function input(module, text) {
    const path = module + ".ts";
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text) };
}

// Native links are keyed by the ids supplied in the reader description.
function withProvider(entry, item) {
    return projectOf({
        modules: [entry],
        roots: [["app", "entry"]],
        library: true,
        maps: [["app", "edge", ["sys", "edge"]]],
        ambient: { app: ["lang:all"], sys: ["lang:all"] },
        libraries: [{ instance: "sys", module: "edge", native: "edge", content: "1", items: [item] }],
    });
}

function placeOf(text, call) {
    const start = text.indexOf(call);
    return { instance: "app", source: "entry", start, end: start + call.length };
}

function example(extra = {}) {
    const facts = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [], ...extra };
    const edge = { text: "export declare function tick(): int32;", name: "tick", id: "edge#tick", facts };
    const call = facts.requires === "nothing" ? "tick()" : "unsafe(() => tick())";
    const entry = input("entry", `import { tick } from "edge"; export function run(): int32 { return ${call}; }`);
    const project = withProvider(entry, edge);
    const checked = api.checkSource(build(caseApi, project));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    return {
        assembly: checked.assembly,
        options,
        use: placeOf(entry.text, call),
    };
}

test("the native link uses the declaration identity and guards the synchronous call", () => {
    const { assembly, options, use } = example();
    const site = api.externals(assembly.program).find(row => row.id === "edge#tick");
    assert.equal(site.id, "edge#tick");
    assert.equal(site.result.type, "i32");
    const missing = emitUniform(assembly, options);
    assert.equal(missing.project, null);
    assert.equal(missing.diagnostic.code, "RUST_LINK");
    assert.deepEqual(missing.diagnostic.site, use);
    api.linkFunction(options, site.id, "native::tick");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(root, /use tsonic_runtime::native;/);
    assert.match(root, /native\(\|\| native::tick\(\)\)/);
});

test("a missing conversion blames the use and a wrong path or effect blames the declaration", () => {
    for (const [path, count, error] of [
        ["native::tick", 0, "none"],
        ["tick()", 1, "none"],
        ["tick", 1, "failure"],
    ]) {
        const { assembly, options, use } = example();
        api.linkFunction(options, "edge#tick", path);
        if (count) {
            api.linkValue(options, "direct");
        }
        api.linkNeeds(options, error, null, null, "safe");
        const { diagnostic, project } = emitUniform(assembly, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "RUST_LINK");
        const site = api.externals(assembly.program).find(row => row.id === "edge#tick");
        const declaration = {
            instance: site.instance,
            source: site.source,
            start: site.start,
            end: "export declare function tick(): int32;".length,
        };
        assert.deepEqual(diagnostic.site, count ? declaration : use);
    }
});

test("a Rust string conversion keeps ordinary errors at the external boundary", () => {
    const facts = { fails: true, reenters: false, thread: "program", requires: "nothing", inputs: [{}] };
    const edge = { text: "export declare function read(path: string): string;", name: "read", id: "edge#read", facts };
    const entry = input(
        "entry",
        'import { read } from "edge"; export function run(path: string): string { return read(path); }',
    );
    const source = withProvider(entry, edge);
    const checked = api.checkSource(build(caseApi, source));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#read", "std::fs::read_to_string");
    api.linkValue(options, "str");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "display", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /std::fs::read_to_string\(\w+\)/);
    assert.match(root, /use tsonic_runtime::fault::from_native;/);
    assert.match(root, /map_err\(\|error\| from_native\(error\)\)\?/);
    assert.doesNotMatch(root, /\.to_owned\(\)|\.as_str\(\)|String::from/);
});

test("duplicate and unfinished links fail only for selected declarations", () => {
    for (const count of [0, 2]) {
        const { assembly, options, use } = example();
        if (!count) {
            api.linkFunction(options, "edge#tick", "native::tick");
        }
        for (let i = 0; i < count; i++) {
            api.linkFunction(options, "edge#tick", "native::tick");
            api.linkValue(options, "direct");
            api.linkNeeds(options, "none", null, null, "safe");
        }
        const result = emitUniform(assembly, options);
        assert.equal(result.project, null);
        assert.equal(result.diagnostic.code, "RUST_LINK");
        assert.deepEqual(result.diagnostic.site, use);
    }
});

function nativeExample(declaration, entryText, name, conversions, future) {
    const facts = {
        fails: false,
        thread: "program",
        requires: "nothing",
        inputs: conversions.slice(0, -1).map(() => (conversions.at(-1) === "borrow" ? { escapes: "result" } : {})),
    };
    const edge = { text: declaration, name, id: "edge#" + name, facts };
    const entry = input("entry", "import { " + name + ' } from "edge"; ' + entryText);
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#" + name, "native::" + name);
    for (const conversion of conversions) {
        api.linkValue(options, conversion);
    }
    api.linkNeeds(options, "none", future && !future.iterator ? "none" : null, future?.close ?? null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    return project.files.find(row => row.path === "lib.rs").text;
}

test("a borrowed native result retains the argument address", () => {
    const root = nativeExample(
        "export declare function same(x: { n: int32 }): borrow<{ n: int32 }, x>;",
        "export function run(x: { n: int32 }): int32 { return same(x).n; }",
        "same",
        ["&", "borrow"],
        false,
    );
    assert.match(
        root,
        /pub fn \w+<'a>\((\w+): &'a [\w:]+\) -> &'a [\w:]+ \{\s*native\(move \|\| native::same\(\1\)\)\s*\}/,
    );
});

test("a native future starts under the loop and propagates close", () => {
    const emit = close =>
        nativeExample(
            "export declare function later(): Task<int32>;",
            "export async function run(): Task<int32> { return await later(); }",
            "later",
            ["direct"],
            { close },
        );
    // Only the returned future may cross the suspension, never the call's input loans.
    const order = /(\w+) = native\(\|\| native::later\(\)\);\s*[^;]*started_with\(native_future\(\1, /;
    for (const close of [null, "native::close"]) {
        const root = emit(close);
        assert.match(root, order);
        assert.ok(root.includes(", " + (close ?? "|_| Ok(())") + "), |"));
        assert.doesNotMatch(root.replace(/native_future\(\w+,/, "native_future(native::later(),"), order);
    }
});

test("native task delivery and explicit close need their own failure edges", () => {
    function emitTask(failslater, failsclose, completion, close) {
        const facts = {
            fails: false,
            reenters: false,
            failslater,
            failsclose,
            thread: "program",
            requires: "nothing",
            inputs: [],
        };
        const edge = { text: "export declare function later(): Task<int32>;", name: "later", id: "edge#later", facts };
        const entry = input(
            "entry",
            'import { later } from "edge"; export function run(): Task<int32> { return later(); }',
        );
        const app = withProvider(entry, edge);
        const checked = api.checkSource(build(caseApi, app));
        assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
        const options = api.createOptions();
        api.selectEntry(options, 0);
        api.linkFunction(options, "edge#later", "native::later");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", completion, close, "safe");
        return emitUniform(checked.assembly, options);
    }
    for (const [result, phase] of [
        [emitTask(false, true, "failure", null), "completion"],
        [emitTask(true, false, "none", "native::close"), "close"],
    ]) {
        assert.equal(result.project, null);
        assert.equal(result.diagnostic.code, "RUST_LINK");
        assert.equal(result.diagnostic.site.source, "edge");
        assert.match(result.diagnostic.message, new RegExp(phase));
    }
    assert.ok(emitTask(false, false, "none", null).project);
    assert.ok(emitTask(true, true, "none", null).project);
    assert.ok(emitTask(true, false, "display", null).project);
    assert.ok(emitTask(false, true, "none", "native::close").project);
});

test("a reached native class has exactly one Rust type path", () => {
    const edge = {
        text: "export declare class Pair implements Copy",
        members: [],
        name: "Pair",
        id: "edge#Pair",
        facts: { category: "handle", identity: true },
    };
    const entry = input("entry", 'import { Pair } from "edge"; export function run(x: Pair): Pair { return x; }');
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    function missingClass() {
        const { project, diagnostic } = emitUniform(checked.assembly, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "RUST_LINK");
        const { end, ...place } = diagnostic.site;
        assert.deepEqual(place, { instance: "app", source: "entry", start: entry.text.indexOf("run(") });
        assert.equal(entry.text.slice(place.start, end), "run");
    }
    missingClass();
    api.linkClass(options, "edge#Pair", "native::Pair");
    assert.equal(
        emitUniform(checked.assembly, options).diagnostic.message,
        "Pair requires Rust PartialEq for native identity",
    );
    api.linkTrait(options, "edge#Pair", "core::cmp::PartialEq");
    assert.equal(
        emitUniform(checked.assembly, options).diagnostic.message,
        "Pair requires Rust Clone for its copy contract",
    );
    api.linkTrait(options, "edge#Pair", "core::clone::Clone");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const all = project.files.map(row => row.text).join("\n");
    assert.equal(all.match(/pub type \w+ = native::Pair;/g)?.length, 1, all);
    api.linkClass(options, "edge#Pair", "native::Other");
    missingClass();
});

test("nested native string containers transfer owners without mapping elements", () => {
    const root = nativeExample(
        "export declare function texts(): (string | null)[];",
        "export function run(): (string | null)[] { return texts(); }",
        "texts",
        ["direct"],
        false,
    );
    assert.equal(root.split("native::texts()").length, 2);
    assert.match(root, /Vec<Option<String>>/);
    assert.doesNotMatch(root, /\.into_iter\(\)|\.to_owned\(\)|\.clone\(\)/);
});

test("a range binds its source before assigning named record fields", () => {
    const root = nativeExample(
        "export declare function bounds(): { start: uint64, end: uint64 };",
        "export function run(): uint64 { return bounds().start; }",
        "bounds",
        ["range(usize)"],
        false,
    );
    assert.equal(root.split("native::bounds()").length, 2);
    assert.match(root, /\.start.*as u64/);
    assert.match(root, /\.end.*as u64/);
});

test("a native callback with a propagation contract returns its failure unchanged", () => {
    const facts = {
        fails: true,
        reenters: true,
        thread: "program",
        requires: "nothing",
        inputs: [{ escapes: "no", calls: ["during"], accepts: "passes" }],
    };
    const edge = {
        text: "export declare function apply(f: () => int32): int32;",
        name: "apply",
        id: "edge#apply",
        facts,
    };
    const entry = input(
        "entry",
        'import { apply } from "edge"; export function run(): int32 { return apply((): int32 => 3); }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#apply", "native::apply");
    api.linkCallback(options, 0, "FnMut");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "failure", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(root, /let (\w+) = \w+; move \|\| -> Result<_, Failure> \{ Ok\(\1\.call\(\)\?\) \}/);
    assert.doesNotMatch(root, /unsafe \{/);
    assert.doesNotMatch(root, /map_err/);
});

test("a copied double reference is confined to the native call", () => {
    const root = nativeExample(
        "export declare function copied(n: int32): int32;",
        "export function run(n: int32): int32 { return copied(n); }",
        "copied",
        ["ref-copy(copy)", "direct"],
        false,
    );
    assert.match(root, /native::copied\(&&/);
});

test("a native callback preserves the owned string vector on both sides of the call", () => {
    const facts = {
        fails: true,
        reenters: true,
        thread: "program",
        requires: "nothing",
        inputs: [{ escapes: "no", calls: ["during"], accepts: "passes" }],
    };
    const edge = {
        text: "export declare function apply(f: (v: owned<string[]>) => string[]): int32;",
        name: "apply",
        id: "edge#apply",
        facts,
    };
    const entry = input(
        "entry",
        'import { apply } from "edge"; export function run(): int32 { return apply((v: owned<string[]>): string[] => move(v)); }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#apply", "native::apply");
    api.linkValue(options, "FnOnce(direct,direct)");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "failure", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(root, /\.call\(\w+\)\?/);
    assert.doesNotMatch(root, /\.into_iter\(\)|\.to_owned\(\)|\.clone\(\)/);
});

test("qualified trait paths allow exactly one member and no expression", () => {
    const path = "<clock::Clock as clock::Source>::tick";
    for (const name of [
        path,
        path + "()",
        path + "::other",
        "< as Source>::tick",
        "<Clock as >::tick",
        "<Clock as Source>::",
    ]) {
        const { assembly, options } = example();
        api.linkFunction(options, "edge#tick", name);
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
        const { project, diagnostic } = emitUniform(assembly, options);
        if (name === path) {
            assert.equal(diagnostic, null);
            assert.ok(project.files.some(row => row.text.includes(path + "()")));
        } else {
            assert.equal(diagnostic.code, "RUST_LINK");
        }
    }
});

test("one provider keeps conversions per closed application regardless of binding order", () => {
    const facts = {
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        inputs: [{ keeps: false, escapes: "result" }],
    };
    const edge = { text: "export declare function same<T>(x: owned<T>): T;", name: "same", id: "edge#same", facts };
    const entry = input(
        "entry",
        'import { same } from "edge"; export function run(): string { same<int32>(1); return same<string>("ok"); }',
    );
    const project = withProvider(entry, edge);
    const { assembly, diagnostics } = api.checkSource(build(caseApi, project));
    assert.ok(assembly, JSON.stringify(diagnostics));
    const all = api.externals(assembly.program);
    const sites = all.filter(site => site.instance !== "driver");
    assert.deepEqual(
        sites.map(site => site.id),
        ["edge#same", "edge#same"],
    );
    const bind = (options, i) => {
        api.linkApplication(options, assembly.program, all.indexOf(sites[i]), "native::same");
        const conversion = "direct";
        api.linkValue(options, conversion);
        api.linkValue(options, conversion);
        api.linkNeeds(options, "none", null, null, "safe");
    };
    for (const first of [0, 1]) {
        const options = api.createOptions();
        api.selectEntry(options, 0);
        assert.throws(
            () => api.linkApplication(options, assembly.program, all.length, "native::same"),
            /Invalid external position/,
        );
        bind(options, first);
        assert.equal(emitClient(assembly, options).diagnostic.code, "RUST_LINK");
        bind(options, 1 - first);
        assert.equal(emitClient(assembly, options).diagnostic, null);
        assert.throws(() => bind(options, first), /Repeated native application/);
    }
});

test("the selected closed external site owns its native bound", () => {
    for (const bound of ["core::clone::Clone", "missing::Trait"]) {
        const { assembly, options } = example();
        api.linkFunction(options, "edge#tick", "native::tick");
        api.linkParameter(options, 0, 0, [], bound);
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
        const { diagnostic, project } = emitUniform(assembly, options);
        if (bound === "core::clone::Clone") {
            assert.equal(diagnostic, null);
            assert.ok(project.files.some(row => row.text.includes("native::tick()")));
        } else {
            assert.equal(project, null);
            assert.equal(diagnostic.code, "RUST_LINK");
            assert.ok(diagnostic.site);
        }
    }
});

test("the same provider cannot be registered twice", () => {
    const { assembly, options } = example();
    for (const register of [
        () => api.linkFunction(options, "edge#tick", "native::tick"),
        () => api.linkFunction(options, "edge#tick", "native::other"),
    ]) {
        register();
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
    }
    assert.equal(emitUniform(assembly, options).diagnostic.code, "RUST_LINK");
});

test("the same native declaration receives distinct explicit type arguments", () => {
    const facts = {
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        types: [{ takes: "plain" }],
        inputs: [],
    };
    const edge = { text: "export declare function size<T>(): int32;", name: "size", id: "edge#size", facts };
    const entry = input(
        "entry",
        'import { size } from "edge"; export function bytes(): int32 { return size<int32>() + size<uint8>(); }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    assert.equal(api.externals(checked.assembly.program).filter(site => site.id === "edge#size").length, 2);
    api.linkFunction(options, "edge#size", "native::size");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /native::size::<i32>\(\)/);
    assert.match(root, /native::size::<u8>\(\)/);
});

test("native field links project the receiver once per call", () => {
    const root = nativeExample(
        "export declare function left(x: { left: int32 }): int32;",
        "export function run(x: { left: int32 }): int32 { return left(x); }",
        "left",
        ["&", "field-copy(direct)"],
        false,
    );
    assert.match(root, /\)\.r#left/);
    assert.doesNotMatch(root, /native::left\(/);
});

test("a native constant is a path expression", () => {
    const root = nativeExample(
        "export declare function answer(): int32;",
        "export function run(): int32 { return answer(); }",
        "answer",
        ["constant"],
        false,
    );
    assert.match(root, /native::answer\b/);
    assert.doesNotMatch(root, /native::answer\(/);
});

test("a closed record of integers meets a native static bound", () => {
    const facts = {
        fails: false,
        reenters: false,
        thread: "any",
        requires: "nothing",
        types: [{ takes: "any" }],
        inputs: [],
    };
    const edge = { text: "export declare function size<T>(): int32;", name: "size", id: "edge#size", facts };
    const entry = input(
        "entry",
        'import { size } from "edge"; export function bytes(): int32 { return size<{ n: int32 }>(); }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#size", "native::size");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    api.linkActual(options, 0, 0, "'static");
    assert.equal(emitUniform(checked.assembly, options).diagnostic, null);
});

test("native value fields keep their Rust spelling through projection", () => {
    const edge = {
        text: "export declare class Pair implements Copy",
        members: [{ id: "edge#Pair.type_", native: "type_", text: "type_: int32;" }],
        name: "Pair",
        id: "edge#Pair",
        facts: { category: "value" },
    };
    const entry = input(
        "entry",
        'import { Pair } from "edge"; export function run(x: Pair): int32 { return x.type_; }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "edge#Pair", "native::Pair");
    api.linkTrait(options, "edge#Pair", "core::marker::Copy");
    api.linkField(options, "edge#Pair", "type_", "type", "direct");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    assert.ok(project.files.some(file => file.text.includes(".r#type")));
    api.linkField(options, "edge#Pair", "type_", "other", "direct");
    assert.equal(emitUniform(checked.assembly, options).diagnostic.code, "RUST_LINK");
});

test("a callback returning a callback transfers the inner function to Held", () => {
    const facts = {
        fails: true,
        reenters: true,
        thread: "program",
        requires: "nothing",
        inputs: [{ escapes: "no", calls: ["during"], accepts: "passes" }],
    };
    const edge = {
        text: "export declare function twice(f: () => () => int32): int32;",
        name: "twice",
        id: "edge#twice",
        facts,
    };
    const entry = input(
        "entry",
        `
import { twice } from "edge";
function three(): int32 { return 3; }
function provide(): () => int32 { return three; }
export function run(): int32 { return twice(provide); }`,
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#twice", "native::twice");
    api.linkValue(options, "FnOnce(FnOnce(direct))");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "failure", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const text = project.files.find(row => row.path === "lib.rs").text;
    assert.match(text, /move \|\| -> Result<[\s\S]*?Held::new\([\s\S]*?move \|\| -> Result</);
});

test("a plain native call does not acquire an ambient executor", () => {
    const { assembly, options } = example();
    api.linkFunction(options, "edge#tick", "native::tick");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(assembly, options);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /native::tick\(\)/);
    assert.doesNotMatch(text, /start::require|ts0_executor/);
});

test("a callback borrows String and Option<String> contents until the call returns", () => {
    const facts = {
        fails: true,
        reenters: true,
        thread: "program",
        requires: "nothing",
        inputs: [{ escapes: "no", calls: ["during"], accepts: "passes" }],
    };
    const edge = {
        text: "export declare function notify(f: (message: string, code: string | null) => void): void;",
        name: "notify",
        id: "edge#notify",
        facts,
    };
    const entry = input(
        "entry",
        'import { notify } from "edge"; export function run(): void { notify((message: string, code: string | null): void => {}); }',
    );
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkFunction(options, "edge#notify", "native::notify");
    api.linkValue(options, "FnMut(direct,direct,direct)");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "failure", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const root = project.files.find(row => row.path === "lib.rs").text;
    assert.match(
        root,
        /move \|(\w+), (\w+)\| -> Result<_, Failure> \{ Ok\(\w+\.call\(&\1, \(\2\)\.as_deref\(\)\)\?\) \}/,
    );
    assert.doesNotMatch(root, /unsafe \{|NonNull/);
});

test("device-capable scalar operations retain their CPU link", () => {
    const { assembly, options } = example({ device: true, deviceRole: "uniform" });
    api.linkFunction(options, "edge#tick", "native::tick");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(assembly, options);
    assert.equal(diagnostic, null);
    assert.ok(project.files.some(row => row.text.includes("native::tick()")));
});

test("native field mappings cannot collapse two source fields", () => {
    const edge = {
        text: "export declare class Pair implements Copy",
        members: [
            { id: "edge#Pair.a", native: "a", text: "a: int32;" },
            { id: "edge#Pair.b", native: "b", text: "b: int32;" },
        ],
        name: "Pair",
        id: "edge#Pair",
        facts: { category: "value" },
    };
    const entry = input("entry", 'import { Pair } from "edge"; export function run(x: Pair): int32 { return x.a; }');
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "edge#Pair", "native::Pair");
    api.linkTrait(options, "edge#Pair", "core::marker::Copy");
    api.linkField(options, "edge#Pair", "a", "b", "direct");
    assert.equal(emitUniform(checked.assembly, options).diagnostic.code, "RUST_LINK");
});

test("native conversion mismatches report the declaration site", () => {
    const facts = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [{}] };
    const edge = { text: "export declare function echo(x: int32): int32;", name: "echo", id: "edge#echo", facts };
    const entry = input("entry", 'import { echo } from "edge"; export function run(): int32 { return echo(1); }');
    const checked = api.checkSource(build(caseApi, withProvider(entry, edge)));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const site = api.externals(checked.assembly.program).find(row => row.instance !== "driver");
    for (const [first, last, reason] of [
        ["str", "direct", /Input conversion/],
        ["direct", "string", /^native::echo: result conversion string does not match the declared Rust return type$/],
    ]) {
        const options = api.createOptions();
        api.selectEntry(options, 0);
        api.linkFunction(options, site.id, "native::echo");
        api.linkValue(options, first);
        api.linkValue(options, last);
        api.linkNeeds(options, "none", null, null, "safe");
        const { project, diagnostic } = emitUniform(checked.assembly, options);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "RUST_LINK");
        assert.equal(diagnostic.site.source, site.source);
        assert.equal(diagnostic.site.start, site.start);
        assert.match(diagnostic.message, reason);
    }
});

test("Rust paths use XID identifiers and advance over complete scalars", () => {
    for (const [path, valid] of [
        ["日本::café", true],
        ["𐐀::x́", true],
        ["x::́a", false],
        ["a‍b::x", false],
        ["a::☀", false],
        ["a::x()", false],
        ["a::x;", false],
        ["a::²", false],
    ]) {
        const { assembly, options } = example();
        api.linkFunction(options, "edge#tick", path);
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
        const { diagnostic, project } = emitUniform(assembly, options);
        if (valid) {
            assert.equal(diagnostic, null);
            assert.ok(project.files.some(row => row.text.includes(path + "()")));
        } else {
            assert.equal(diagnostic.code, "RUST_LINK");
        }
    }
});

test("only a linked unsafe declaration needs an isolated acknowledged invocation", () => {
    for (const safety of ["safe", "unsafe"]) {
        const { assembly, options } = example({ requires: { text: "the lane is in range" } });
        api.linkFunction(options, "edge#tick", "native::tick");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, safety);
        const { project, diagnostic } = emitUniform(assembly, options);
        assert.equal(diagnostic, null);
        const code = project.files.map(file => file.text).join("\n");
        assert.match(code, /native::tick\(\)/);
        assert.doesNotMatch(code, /unsafe fn external_|unsafe \{ crate::external_/);
        assert.equal(/mod ts0_native_external_/.test(code), safety === "unsafe", code);
        assert.equal(/SAFETY: source caller acknowledges "the lane is in range"/.test(code), safety === "unsafe", code);
        assert.equal(/unsafe \{ native::tick\(\) \}/.test(code), safety === "unsafe", code);
        assert.equal(code.match(/unsafe \{/g)?.length ?? 0, Number(safety === "unsafe"));
    }
});

test("missing native safety or an unacknowledged unsafe declaration fails at the link", () => {
    for (const safety of ["unsafe", "", undefined]) {
        const { assembly, options } = example();
        api.linkFunction(options, "edge#tick", "native::tick");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, safety);
        const { diagnostic } = emitUniform(assembly, options);
        assert.equal(diagnostic.code, "RUST_LINK");
        assert.ok(diagnostic.site);
    }
});

test("selection keeps dense marks distinct from their program positions", () => {
    const source = sourceProject(false);
    api.addModule(
        source,
        "project",
        "main.ts",
        Buffer.from(`
        import { attr, cname, deprecated } from "lang:attributes";
        attr(cname("main"));
        export function skipped(): int32 { return 1; }
        attr(deprecated("only this one"));
        export function selected(): int32 { return 2; }
    `),
    );
    api.addRoot(source, "project", "main.ts");
    const checked = api.checkSource(source);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const entries = api.programEntries(checked.assembly.program);
    const choose = (...names) => {
        const options = api.createOptions();
        for (const name of names) {
            api.selectEntry(
                options,
                entries.findIndex(entry => entry.name === name),
            );
        }
        return emitUniform(checked.assembly, options);
    };
    const { project, diagnostic } = choose("selected");
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/deprecated\(note = "only this one"\)/g)?.length, 1);
    assert.doesNotMatch(text, /export_name/);
    assert.equal(choose("skipped").diagnostic.code, "RUST_ATTRIBUTE");
    assert.equal(choose("selected", "selected").diagnostic.message, "Repeated at choice 1");
});

test("named requests preserve missing, repeated and invalid choices for shared selection", () => {
    const entry = input("entry", "export function a(): int32 { return 3; } export function b(): int32 { return 2; }");
    const checked = api.checkSource(
        build(caseApi, { modules: [entry], roots: [["app", "entry"]], library: true, maps: [], limits }),
    );
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const call = (...names) => emit(checked.assembly, 0, names);
    assert.deepEqual(
        call("b", "a").manifest.exports.map(row => row.name),
        ["b", "a"],
    );
    assert.equal(call("a", "none", "a").failed, "RUST_EXPORT Missing at choice 1");
    assert.equal(call("b", "a", "b").failed, "RUST_EXPORT Repeated at choice 2");
    assert.equal(call().failed, "RUST_EXPORT NoLibraryEntry");
    assert.equal(emit(checked.assembly, 1, ["a"]).failed, "RUST_EXPORT InvalidRoot at choice 0");
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.selectNamedEntry(options, 0, "a");
    assert.equal(emitUniform(checked.assembly, options).diagnostic.message, "Repeated at choice 1");
});

test("a native iterator delivers directly and binds only its specified close", () => {
    for (const close of [null, "native::close"]) {
        const root = nativeExample(
            "export declare function values(): Sequence<int32>;",
            "export function run(): Sequence<int32> { return values(); }",
            "values",
            ["iterator(direct)"],
            { iterator: true, close },
        );
        assert.match(root, /sequence::cursor\(Steps\(Some\(move .*Ok\(source\.next\(\)\.map\(\|/);
        assert.equal(root.includes("native::close(&mut source)?"), close !== null, root);
    }
});
