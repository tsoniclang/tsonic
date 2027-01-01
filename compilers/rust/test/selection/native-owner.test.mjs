import { caseApi } from "../support/adapter.mjs";
import { emitUniform } from "../support/boundary/frame.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { shared } from "../support/adapter.mjs";
import { application, build as compile, execute, heap, runClient } from "../support/build.mjs";

const { build } = await shared("current.mjs");
const { limits, projectOf } = await shared("read.mjs");

function input(module, text) {
    const path = module + ".ts";
    return { instance: "app", module, logical: path, path, text, bytes: Buffer.from(text) };
}

function edgeProject(entry, items, library = true) {
    return build(
        api,
        projectOf({
            ambient: { app: ["lang:all"], sys: ["lang:all"] },
            modules: [entry],
            roots: [["app", "entry"]],
            library,
            maps: [["app", "edge", ["sys", "edge"]]],
            libraries: [{ instance: "sys", module: "edge", native: "edge", content: "1", items }],
            limits,
        }),
    );
}

function nativeClass(name, header, facts, members = []) {
    return { name, id: "edge#" + name, text: "export declare class " + header, facts, members };
}

function networkProject() {
    const effect = { fails: false, requires: "nothing", thread: "any" };
    const edge = [
        nativeClass("NetworkRow", "NetworkRow", { category: "owner", release: "platform" }),
        ...[
            ["network_snapshot", "(): NetworkRow[];", []],
            ["inspect", "(row: NetworkRow): boolean;", [{ escapes: "no" }]],
            ["consume", "(rows: owned<NetworkRow[]>): uint32;", [{}]],
        ].map(([name, signature, inputs]) => ({
            name,
            id: "edge#" + name,
            text: "export declare function " + name + signature,
            facts: { ...effect, inputs },
        })),
    ];
    const entry = input(
        "entry",
        `
        import { network_snapshot, inspect, consume } from "edge";
        export function networkInterfaces(pass: boolean): uint32 {
            const rows = network_snapshot();
            if (inspect(rows[0])) return 0;
            if (pass) return consume(move(rows));
            return 4096;
        }
    `,
    );
    const result = api.checkSource(edgeProject(entry, edge));
    assert.ok(result.assembly, JSON.stringify(result.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    // A non-Clone type in a different crate makes both copying and an
    // implementation of the runtime's Release trait compile errors.
    api.linkClass(options, "edge#NetworkRow", "std::sync::Once");
    for (const [name, values] of [
        ["network_snapshot", ["direct"]],
        ["inspect", ["&", "direct"]],
        ["consume", ["vec(direct)", "direct"]],
    ]) {
        api.linkFunction(options, "edge#" + name, "native::" + name);
        for (const value of values) {
            api.linkValue(options, value);
        }
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = emitUniform(result.assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    return project;
}

test("networkInterfaces owns the native rows in the original allocation", () => {
    const project = networkProject();
    project.files.find(file => file.path === "lib.rs").text += `
mod native {
    use std::sync::{Once, atomic::{AtomicUsize, Ordering::Relaxed}};
    static ADDRESS: AtomicUsize = AtomicUsize::new(0);
    pub fn network_snapshot() -> Vec<Once> {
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
    library::case_driver::finish(async {
        check();
        Ok(())
    }).unwrap();
}
fn check() {
    for pass in [false, true] {
        let before = heap::REQUESTED.load(Relaxed);
        assert_eq!(library::network_interfaces(pass).unwrap(), 4096);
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
        build(caseApi, {
            modules: [entry],
            roots: [["app", "entry"]],
            library: true,
            libraries,
            maps: [["app", "lib", ["sys", "lib"]]],
            limits,
        }),
    );
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.diagnostics));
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
    return emitUniform(checked.assembly, options);
}

const camera = `
import { drop } from "lang:classes";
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
    const { end, ...site } = diagnostic.site;
    assert.deepEqual(site, { instance: "app", source: "entry", start: source.indexOf(at) });
    assert.ok(end > site.start && end <= source.length);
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
import { Sequence } from "lang:sequences";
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
    runClient(project, "fn main() { assert_eq!(library::run(), 42); }");
});

test("only the native invocation receives the UTF-8 premise", () => {
    const facts = {
        fails: false,
        thread: "any",
        requires: { text: "The input is valid UTF-8." },
        inputs: [{ escapes: "no" }],
    };
    const edge = [
        { name: "textOf", id: "edge#textOf", text: "export declare function textOf(bytes: uint8[]): string;", facts },
    ];
    const entry = input(
        "entry",
        `
        import { unsafe } from "lang:unsafe";
        import { textOf } from "edge";
        export function main(): void {
            const bytes: uint8[] = [65, 66];
            const text = unsafe(() => textOf(bytes));
            if (text !== "AB") throw new Error("conversion");
        }`,
    );
    const checked = api.checkSource(edgeProject(entry, edge, false));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.linkFunction(options, "edge#textOf", "alloc::str::from_utf8_unchecked");
    api.linkValue(options, "&");
    api.linkValue(options, "copy-str");
    api.linkNeeds(options, "none", null, null, "unsafe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "main.rs").text;
    assert.match(
        text,
        /match \(\s*argument,\s*\) \{ \(input0,\) => \/\/ SAFETY: source caller acknowledges "The input is valid UTF-8\."/,
    );
    assert.match(text, /extern crate alloc;/);
    assert.match(text, /unsafe \{ alloc::str::from_utf8_unchecked\(input0\) \}/);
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
        const edge = [
            nativeClass("Record", "Record implements Copy", { category: "value" }, [
                { id: "recordLength", text: `length: ${source};` },
            ]),
        ];
        const entry = input(
            "entry",
            `import { Record } from "edge";
            export function run(x: mut<Record>, n: ${source}): ${source} {
                const first = x.length;
                x.length = n;
                return first;
            }`,
        );
        const checked = api.checkSource(edgeProject(entry, edge));
        assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
        function emit(width) {
            const options = api.createOptions();
            api.selectEntry(options, 0);
            api.linkClass(options, "edge#Record", "native::Record");
            api.linkTrait(options, "edge#Record", "core::marker::Copy");
            api.linkField(options, "edge#Record", "length", "length", width);
            return emitUniform(checked.assembly, options);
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
    const edge = [
        nativeClass("Token", "Token", { category: "owner", release: "platform" }),
        nativeClass("Counter", "Counter implements Copy", { category: "value" }, [
            { id: "counterN", text: "n: int32;" },
        ]),
    ];
    const entry = input(
        "entry",
        `
        import { Token, Counter } from "edge";
        export type Ticket = Token;
        export type TransferTicket = Ticket;
        export function transfer(x: owned<Ticket>, c: Counter): Token { return move(x); }
    `,
    );
    const checked = api.checkSource(edgeProject(entry, edge));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "edge#Token", "native::Token");
    api.linkClass(options, "edge#Counter", "native::Counter");
    api.linkTrait(options, "edge#Counter", "core::marker::Copy");
    api.linkField(options, "edge#Counter", "n", "n", "direct");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const token = project.manifest.types.find(row => row.name === "Ticket");
    assert.ok(token, JSON.stringify(project.manifest.types));
    assert.equal(token.nativeOwner, true);
    assert.deepEqual(token.aliases, ["TransferTicket"]);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /pub use crate::entry::Ticket as TransferTicket;/);
    assert.equal(project.manifest.types.find(row => row.name === "Counter").nativeOwner, false);
    assert.deepEqual(project.manifest.exports[0].types, [
        "tsonic_runtime::Owned<tsonic_runtime::Native<crate::types::Ticket>>",
        "&crate::types::Counter",
    ]);
});

function workerProject(worker = "worker", retirement = false) {
    const local = worker === "boxed-once";
    const type = local ? "once<() => void>" : "once<() => void> & Send";
    const entry = input(
        "entry",
        `
        import { submit, note } from "edge";
        import { Send } from "lang:capabilities";
        import { drop } from "lang:classes";
        type Job = ${type};
        type Work = { run: Job };
        class Ticket {
            readonly fail: boolean;
            constructor(fail: boolean) { this.fail = fail; }
            @drop close(this: mut<Ticket>): void {
                note(2);
            }
        }
        ${
            local
                ? `
        function chain(inner: owned<Job>): Job {
            const wrapped: Job = move((): void => { inner(); });
            return move(wrapped);
        }`
                : ""
        }
        function launch(work: owned<Work>, deep: boolean): void {
            const { run } = move(work);
            ${
                local
                    ? `
            let pending = move(run);
            const count: uint32 = deep ? 50000 : 1;
            for (let index: uint32 = 0; index < count; index += 1) {
                pending = chain(move(pending));
            }
            submit(move(pending));`
                    : "submit(move(run));"
            }
        }
        export function run(fail: boolean): void {
            const ticket = new Ticket(fail);
            launch({ run: move((): void => {
                note(1);
                if (!ticket.fail) { throw new Error("call"); }
            }) }, fail);
        }`,
    );
    const job =
        local || retirement
            ? { keeps: true, calls: ["later"], accepts: "native" }
            : { executor: "fresh", accepts: "native", calls: ["later", "foreign"], keeps: true };
    const edge = [
        ["submit", "job: owned<" + type + ">", job],
        ["note", "n: int32", {}],
    ].map(([name, args, facts]) => ({
        name,
        id: "edge#" + name,
        text: "export declare function " + name + "(" + args + "): void;",
        facts: { fails: name === "submit", thread: "any", requires: "nothing", inputs: [facts] },
    }));
    const checked = api.checkSource(edgeProject(entry, edge));
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    for (const [name, mode, error] of [
        ["submit", worker, "failure"],
        ["note", "direct", "none"],
    ]) {
        api.linkFunction(options, "edge#" + name, "native::" + name);
        api.linkValue(options, mode);
        api.linkValue(options, "direct");
        api.linkNeeds(options, error, null, null, "safe");
    }
    return emitUniform(checked.assembly, options);
}

test("a stored Send job is consumed on early completion or rejection and ends exactly once", () => {
    const { project, diagnostic } = workerProject();
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    project.files.find(file => file.path === "lib.rs").text += `
pub mod native {
    use std::sync::atomic::{AtomicI32, Ordering::SeqCst};
    use tsonic_runtime::Failure;
    pub static SEEN: AtomicI32 = AtomicI32::new(0);
    pub static OUTCOME: std::sync::Mutex<Option<Result<(), Failure>>> = std::sync::Mutex::new(None);
    pub fn note(n: i32) { SEEN.fetch_add(n, SeqCst); }
    pub fn submit(job: impl FnOnce() -> Result<(), Failure> + Send + 'static) -> Result<(), Failure> {
        if SEEN.load(SeqCst) < 0 {
            return Err(Failure::new("refused", "submit"));
        }
        let result = std::thread::spawn(job).join().unwrap();
        *OUTCOME.lock().unwrap() = Some(result);
        Ok(())
    }
}`;
    runClient(
        project,
        `
use library::native::SEEN;
use std::sync::atomic::Ordering::SeqCst;
fn main() {
    for (before, fail, expected, after) in [(-10, false, "refused", -8), (-10, true, "refused", -8),
                                             (0, false, "call", 3), (0, true, "", 3)] {
        SEEN.store(before, SeqCst);
        let launch = library::run(fail);
        let accepted = library::native::OUTCOME.lock().unwrap().take();
        assert_eq!(accepted.is_some(), before == 0);
        assert_eq!(launch.is_ok(), before == 0);
        let result = accepted.unwrap_or(launch);
        if expected.is_empty() {
            result.unwrap();
        } else {
            assert_eq!(result.unwrap_err().message(), expected);
        }
        assert_eq!(SEEN.load(SeqCst), after);
    }
}`,
    );
});

test("a sendable retirement action without a worker contract cannot use a worker link", () => {
    const { diagnostic } = workerProject("worker", true);
    assert.equal(diagnostic.code, "RUST_LINK");
    assert.match(JSON.stringify(diagnostic), /matching thread evidence|own execution/);
});

test("an ordinary native closure has no outcome path for a stored consuming job", () => {
    const { diagnostic } = workerProject("once(direct)");
    assert.equal(diagnostic.code, "RUST_LINK");
});

test("a boxed action preserves failure and discards 50000 nested jobs on one release stack", () => {
    const { project, diagnostic } = workerProject("boxed-once");
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    project.files.find(file => file.path === "lib.rs").text += `
pub mod native {
    use std::sync::atomic::{AtomicI32, Ordering::SeqCst};
    use tsonic_runtime::Failure;
    pub static SEEN: AtomicI32 = AtomicI32::new(0);
    pub fn note(n: i32) { SEEN.fetch_add(n, SeqCst); }
    type Retire = Box<dyn FnOnce() -> Result<(), Failure>>;
    pub fn submit(job: Retire) -> Result<(), Failure> {
        if SEEN.load(SeqCst) < 0 {
            drop(job);
            return Ok(());
        }
        job()
    }
}`;
    runClient(
        project,
        `
use library::native::SEEN;
use std::sync::atomic::Ordering::SeqCst;
fn main() {
    SEEN.store(-10, SeqCst);
    library::run(true).unwrap();
    assert_eq!(SEEN.load(SeqCst), -8);
    SEEN.store(0, SeqCst);
    assert_eq!(library::run(false).unwrap_err().message(), "call");
    assert_eq!(SEEN.load(SeqCst), 3);
}`,
    );
});

test("a bound on a type witness transfers no release duty until an owned value crosses", () => {
    for (const mode of ["witness", "borrow", "owned"]) {
        const value = mode !== "witness";
        const moving = mode === "owned";
        const parameter = moving ? "item: owned<T>" : value ? "item: T" : "";
        const argument = moving ? "move(item)" : value ? "item" : "";
        const entry = input(
            "entry",
            `
            import { reserve } from "edge";
            import { drop } from "lang:classes";
            class Ticket {
                live: boolean;
                constructor() { this.live = true; }
                @drop close(this: mut<Ticket>): void { this.live = false; }
            }
            export function run(): void {
                ${value ? "const item = new Ticket();" : ""}
                reserve<Ticket>(${argument});
            }`,
        );
        const edge = {
            name: "reserve",
            id: "edge#reserve",
            text: "export declare function reserve<T>(" + parameter + "): void;",
            facts: {
                fails: false,
                requires: "nothing",
                thread: "any",
                types: [{ takes: "any" }],
                inputs: value ? [moving ? {} : { escapes: "no" }] : [],
            },
        };
        const checked = api.checkSource(edgeProject(entry, [edge]));
        assert.ok(checked.assembly, mode + JSON.stringify(checked.issue ?? checked.diagnostics));
        const options = api.createOptions();
        api.selectEntry(options, 0);
        api.linkFunction(options, edge.id, "native::reserve");
        if (value) {
            api.linkValue(options, moving ? "direct" : "&");
        }
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
        api.linkActual(options, 0, 0, "'static");
        const { diagnostic } = emitUniform(checked.assembly, options);
        if (moving) {
            assert.match(JSON.stringify(diagnostic), /needs planned release/);
        } else {
            assert.equal(diagnostic, null, mode);
        }
    }
});

test("a native Copy argument reads the value once and raw path segments keep their identity", () => {
    const edge = [
        nativeClass("Token", "Token implements Copy", { category: "value" }),
        {
            name: "peek",
            id: "edge#peek",
            text: "export declare function peek(item: Token): int32;",
            facts: { fails: false, thread: "any", requires: "nothing", inputs: [{ escapes: "no" }] },
        },
    ];
    const entry = input(
        "entry",
        'import { Token, peek } from "edge"; export function run(t: Token): int32 { return peek(t); }',
    );
    const checked = api.checkSource(edgeProject(entry, edge));
    assert.ok(checked.assembly, JSON.stringify(checked.issue ?? checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.linkClass(options, "edge#Token", "crate::native::loop::Token");
    api.linkTrait(options, "edge#Token", "core::marker::Copy");
    api.linkFunction(options, "edge#peek", "crate::native::loop::match");
    api.linkValue(options, "direct");
    api.linkValue(options, "direct");
    api.linkNeeds(options, "none", null, null, "safe");
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const root = project.files.find(file => file.path === "lib.rs");
    assert.doesNotMatch(root.text, /extern crate alloc/);
    root.text += `
pub mod native {
    pub mod r#loop {
        #[derive(Clone, Copy)] pub struct Token(pub i32);
        pub fn r#match(item: Token) -> i32 { item.0 }
    }
}`;
    runClient(project, "fn main() { assert_eq!(library::run(&library::native::r#loop::Token(27)), 27); }");
});

test("the native optional preserves the selected string loan at the result boundary", () => {
    const item = {
        name: "first",
        id: "edge#first",
        text: "export declare function first(value: string): borrow<string | null, value>;",
        facts: { inputs: [{ escapes: "result" }], fails: false, reenters: false, requires: "nothing", thread: "any" },
    };
    const entry = input(
        "entry",
        `
        import { first } from "edge";
        export function run(word: string): string { return first(word) ?? "missing"; }
    `,
    );
    const result = api.checkSource(edgeProject(entry, [item]));
    assert.ok(result.assembly, JSON.stringify(result.diagnostics));
    function linked(form) {
        const options = api.createOptions();
        api.selectEntry(options, 0);
        api.linkFunction(options, item.id, "native::first");
        api.linkValue(options, "str");
        api.linkValue(options, form);
        api.linkNeeds(options, "none", null, null, "safe");
        return emitUniform(result.assembly, options);
    }
    assert.equal(linked("option(copy-str)").diagnostic?.code, "RUST_LINK");
    const { project, diagnostic } = linked("option(borrow)");
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    project.files.find(file => file.path === "lib.rs").text += `
mod native {
    pub fn first(word: &str) -> Option<&str> {
        word.split_whitespace().next()
    }
}`;
    runClient(
        project,
        `fn main() {
        assert_eq!(library::run("first second"), "first");
        assert_eq!(library::run(""), "missing");
    }`,
    );
});

test("a foreign string literal uses the selected slice or whole string input", () => {
    const items = ["slice", "whole"].map(name => ({
        name,
        id: "edge#" + name,
        text: `export declare function ${name}(value: string): boolean;`,
        facts: { inputs: [{ escapes: "no" }], fails: false, reenters: false, requires: "nothing", thread: "any" },
    }));
    const entry = input(
        "entry",
        `import {slice,whole} from "edge";
        export function run(): boolean { return slice("slice") && whole("whole"); }`,
    );
    const checked = api.checkSource(edgeProject(entry, items));
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    for (const item of items) {
        api.linkFunction(options, item.id, "native::" + item.name);
        api.linkValue(options, item.name === "slice" ? "str" : "&");
        api.linkValue(options, "direct");
        api.linkNeeds(options, "none", null, null, "safe");
    }
    const { project, diagnostic } = emitUniform(checked.assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /String::from\("slice"\)/);
    assert.match(code, /String::from\("whole"\)/);
    project.files.find(file => file.path === "lib.rs").text += `
mod native {
    pub fn slice(text: &str) -> bool { text == "slice" }
    pub fn whole(text: &String) -> bool { text == "whole" }
}`;
    runClient(project, "fn main() { assert!(library::run()); }");
});
