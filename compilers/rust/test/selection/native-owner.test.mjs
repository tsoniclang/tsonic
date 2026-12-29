import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";
import { application, build as compile, execute, heap, runClient } from "../support/build.mjs";

const { build } = await shared("current.mjs");
const { limits } = await shared("read.mjs");

function input(module, text) {
    const path = module + ".ts";
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text) };
}

function networkProject() {
    const edge = input(
        "edge",
        `
        export declare class NetworkRow {}
        export declare function networkSnapshot(): NetworkRow[];
        export declare function inspect(row: NetworkRow): boolean;
        export declare function consume(rows: owned<NetworkRow[]>): uint32;
    `,
    );
    const effect = { fails: false, requires: "nothing", thread: "any" };
    edge.named = [
        { name: "NetworkRow", id: "edge#NetworkRow", facts: { category: "owner", release: "platform" } },
        ...["networkSnapshot", "inspect", "consume"].map(name => ({
            name,
            id: "edge#" + name,
            facts: {
                ...effect,
                inputs: name === "networkSnapshot" ? [] : [name === "inspect" ? { escapes: "no" } : {}],
            },
        })),
    ];
    const entry = input(
        "entry",
        `
        import { networkSnapshot, inspect, consume } from "./edge";
        export function networkInterfaces(pass: boolean): uint32 {
            const rows = networkSnapshot();
            if (inspect(rows[0])) return 0;
            if (pass) return consume(move(rows));
            return 4096;
        }
    `,
    );
    const result = api.checkSource(
        build(api, { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits }),
    );
    assert.ok(result.program, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    // A non-Clone type in a different crate makes both copying and an
    // implementation of the runtime's Release trait compile errors.
    api.linkClass(options, "edge#NetworkRow", "std::sync::Once");
    for (const [name, values] of [
        ["networkSnapshot", ["direct"]],
        ["inspect", ["&", "direct"]],
        ["consume", ["vec(direct)", "direct"]],
    ]) {
        api.linkFunction(options, "edge#" + name, "native::" + name);
        for (const value of values) {
            api.linkValue(options, value);
        }
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = api.emitRust(result.program, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    return project;
}

test("networkInterfaces owns the native rows in the original allocation", () => {
    const project = networkProject();
    project.files.find(file => file.path === "lib.rs").text += `
mod native {
    use std::sync::{Once, atomic::{AtomicUsize, Ordering::Relaxed}};
    static ADDRESS: AtomicUsize = AtomicUsize::new(0);
    pub fn networkSnapshot() -> Vec<Once> {
        let rows: Vec<_> = (0..4096).map(|_| Once::new()).collect();
        ADDRESS.store(rows.as_ptr().addr(), Relaxed);
        rows
    }
    pub fn inspect(row: &Once) -> bool {
        assert_eq!(std::ptr::from_ref(row).addr(), ADDRESS.load(Relaxed));
        row.is_completed()
    }
    pub fn consume(rows: Vec<Once>) -> u32 {
        assert_eq!(rows.as_ptr().addr(), ADDRESS.load(Relaxed));
        rows.len() as u32
    }
}`;
    runClient(
        project,
        `
${heap}
fn main() {
    tsonic_runtime::start::enter(|| {
        check();
        Ok(())
    }).unwrap();
}
fn check() {
    for pass in [false, true] {
        let before = heap::REQUESTED.load(Relaxed);
        assert_eq!(library::networkInterfaces(pass).unwrap(), 4096);
        assert_eq!(heap::REQUESTED.load(Relaxed) - before, 4096 * size_of::<std::sync::Once>());
    }
}`,
    );
});

function deque(source, { fixed = false, borrowed = false } = {}) {
    const generic = fixed ? "" : "<T>";
    const item = fixed ? "Sequence<int32>" : "T";
    const storage = borrowed ? "borrow<T>" : item + "[]";
    const call = { fails: false, thread: "any", requires: "nothing", inputs: [] };
    const members = [
        { id: "items", text: `private items: ${storage};`, facts: {} },
        { id: "make", text: "constructor();", facts: call },
        {
            id: "push",
            text: `push(this: mut<Deque${generic}>, item: owned<${item}>): void;`,
            facts: { ...call, inputs: [{ keeps: true }], receiver: { escapes: "no", writes: ["contents", "none"] } },
        },
    ];
    if (!fixed) {
        members.push({
            id: "pop",
            text: "pop(this: mut<Deque<T>>): T | null;",
            facts: { ...call, receiver: { escapes: "result", writes: ["contents", "none"] } },
        });
    }
    const facts = { category: "owner", release: "platform" };
    if (!fixed) {
        facts.types = [{ takes: "any" }];
    }
    const items = [
        {
            id: "Deque",
            name: "Deque",
            text: "export declare class Deque" + generic,
            facts,
            members: borrowed ? members.slice(0, 1) : members,
        },
        {
            id: "note",
            name: "note",
            text: "export declare function note(n: int32): void;",
            facts: { ...call, inputs: [{ escapes: "no" }] },
        },
    ];
    const entry = input("entry", source);
    const libraries = [{ instance: "sys", module: "lib", native: "Lib", content: "1", items }];
    const checked = api.checkSource(
        build(api, {
            modules: [entry],
            roots: [["app", "entry"]],
            library: true,
            libraries,
            maps: [["app", "lib", ["sys", "lib"]]],
            limits,
        }),
    );
    assert.ok(checked.program, JSON.stringify(checked.issue ?? checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "Deque", "crate::provider::Deque");
    for (const [name, values] of [
        ["make", ["direct"]],
        ["push", ["&mut", "direct", "direct"]],
        ["pop", ["&mut", "option(direct)"]],
        ["note", ["direct", "direct"]],
    ]) {
        api.linkFunction(options, name, "crate::provider::" + name);
        for (const value of values) {
            api.linkValue(options, value);
        }
        api.linkNeeds(options, "none", null, null, "safe");
    }
    return api.emitRust(checked.program, options);
}

const camera = `
import { Deque, note } from "lib";
class Camera {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<this>): void { note(this.n); }
}`;

function refusesRetained(source, at, options) {
    const { project, diagnostic } = deque(source, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_LINK");
    assert.equal(diagnostic.message, "Deque: Rust Drop cannot perform the planned release of a retained item");
    assert.deepEqual(diagnostic.site, { instance: "app", source: "entry", start: source.indexOf(at) });
}

test("native drop cannot run the hooks of the two items remaining after a pop", () => {
    refusesRetained(
        camera +
            `
export function run(): int32 {
    let d = new Deque<Camera>();
    d.push(new Camera(1));
    d.push(new Camera(2));
    d.push(new Camera(3));
    const item = d.pop();
    return item === null ? 0 : item.n;
}`,
        "new Deque",
    );
});

test("a retained release with no native call is refused at the demand for its type", () => {
    refusesRetained(
        camera +
            `
export function run(d: owned<Deque<Camera>>): int32 { return 42; }`,
        "run",
    );
});

for (const fixed of [false, true]) {
    test("native drop cannot deliver a sequence close failure in a " + (fixed ? "fixed" : "generic") + " field", () => {
        refusesRetained(
            `
import { Deque } from "lib";
function* items(n: owned<int32>): Sequence<int32> {
    try { yield n; } finally { if (n < 0) throw new Error("close"); }
}
export function run(): void {
    let d = new Deque${fixed ? "" : "<Sequence<int32>>"}();
    d.push(items(-1));
}`,
            "new Deque",
            { fixed },
        );
    });
}

test("a private loan imposes no owner release on the native class", () => {
    const { diagnostic } = deque(
        camera +
            `
export function run(d: Deque<Camera>): int32 { return 42; }`,
        { borrowed: true },
    );
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
});

test("a native deque can keep and return plain values", () => {
    const { project, diagnostic } = deque(`
import { Deque } from "lib";
export function run(): int32 {
    let d = new Deque<int32>();
    d.push(42);
    const item = d.pop();
    return item === null ? 0 : item;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    project.files.find(file => file.path === "lib.rs").text += `
mod provider {
    pub type Deque<T> = Vec<T>;
    pub fn make() -> Deque<i32> { Vec::new() }
    pub fn push(d: &mut Deque<i32>, n: i32) { d.push(n); }
    pub fn pop(d: &mut Deque<i32>) -> Option<i32> { d.pop() }
}`;
    runClient(
        project,
        "fn main() { assert_eq!(tsonic_runtime::start::finish(async { library::run() }).unwrap(), 42); }",
    );
});

test("only the native invocation receives the UTF-8 premise", () => {
    const edge = input("edge", "export declare function textOf(bytes: uint8[]): string;");
    const facts = {
        fails: false,
        thread: "any",
        requires: { text: "The input is valid UTF-8." },
        inputs: [{ escapes: "no" }],
    };
    edge.named = [{ name: "textOf", id: "edge#textOf", facts }];
    const entry = input(
        "entry",
        `
        import { textOf } from "./edge";
        export function main(): void {
            const bytes: uint8[] = [65, 66];
            const text = unsafe(() => textOf(bytes));
            if (text !== "AB") throw new Error("conversion");
        }`,
    );
    const source = { modules: [entry, edge], roots: [["app", "entry"]], library: false, maps: [], limits };
    const checked = api.checkSource(build(api, source));
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.linkFunction(options, "edge#textOf", "std::str::from_utf8_unchecked");
    api.linkValue(options, "&");
    api.linkValue(options, "copy-str");
    api.linkNeeds(options, "none", null, null, "unsafe");
    const { project, diagnostic } = api.emitRust(checked.program, options);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "main.rs").text;
    assert.match(
        text,
        /match \([^)]*,\) \{ \(input0,\) => \/\/ SAFETY: source caller acknowledges "The input is valid UTF-8\."/,
    );
    assert.match(text, /unsafe \{ std::str::from_utf8_unchecked\(input0\) \}/);
    assert.doesNotMatch(text, /pub use ts0_native_|unsafe fn external_/);
    const folder = application(project);
    const result = execute(folder, compile(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("pointer-sized fields preserve their width and sign in both directions", () => {
    for (const [source, storage, other] of [
        ["uint64", "usize", "isize"],
        ["int64", "isize", "usize"],
    ]) {
        const edge = input("edge", `export declare class Record implements Copy { length: ${source}; }`);
        edge.named = [{ name: "Record", id: "edge#Record", facts: { category: "value" } }];
        const entry = input(
            "entry",
            `import { Record } from "./edge";
            export function run(x: mut<Record>, n: ${source}): ${source} {
                const first = x.length;
                x.length = n;
                return first;
            }`,
        );
        const checked = api.checkSource(
            build(api, { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits }),
        );
        assert.ok(checked.program, JSON.stringify(checked.diagnostics));
        function emit(width) {
            const options = api.createOptions();
            api.selectEntry(options, 0);
            api.linkClass(options, "edge#Record", "native::Record");
            api.linkTrait(options, "edge#Record", "core::marker::Copy");
            api.linkField(options, "edge#Record", "length", "length", width);
            return api.emitRust(checked.program, options);
        }
        assert.equal(emit(other).diagnostic.code, "RUST_LINK");
        const { project, diagnostic } = emit(storage);
        assert.equal(diagnostic, null);
        const code = project.files.map(file => file.text).join("\n");
        assert.ok(code.includes(".r#length"));
        assert.ok(code.includes(" as " + storage));
        assert.ok(code.includes(" as " + storage[0] + "64"));
    }
});

test("public bindings identify foreign owners independently of class names", () => {
    const edge = input(
        "edge",
        `
        export declare class Token {}
        export declare class Counter implements Copy { n: int32; }
    `,
    );
    edge.named = [
        { name: "Token", id: "edge#Token", facts: { category: "owner", release: "platform" } },
        { name: "Counter", id: "edge#Counter", facts: { category: "value" } },
    ];
    const entry = input(
        "entry",
        `
        import { Token, Counter } from "./edge";
        export type Ticket = Token;
        export function transfer(x: owned<Ticket>, c: Counter): Token { return move(x); }
    `,
    );
    const checked = api.checkSource(
        build(api, { modules: [entry, edge], roots: [["app", "entry"]], library: true, maps: [], limits }),
    );
    assert.ok(checked.program, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "edge#Token", "native::Token");
    api.linkClass(options, "edge#Counter", "native::Counter");
    api.linkTrait(options, "edge#Counter", "core::marker::Copy");
    api.linkField(options, "edge#Counter", "n", "n", "direct");
    const { project, diagnostic } = api.emitRust(checked.program, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const token = project.manifest.types.find(row => row.name === "Token");
    assert.equal(token.nativeOwner, true);
    assert.ok(token.aliases.includes("Ticket"));
    assert.equal(project.manifest.types.find(row => row.name === "Counter").nativeOwner, false);
    assert.match(project.manifest.exports[0].types[0], /Owned<tsonic_runtime::Native</);
});
