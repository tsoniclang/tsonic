import { checkReadParameters } from "../architecture/read-parameters.mjs";
import { emitText } from "./source.mjs";
import { stagePlatform } from "../programs/applications/packages.mjs";
import { caseApi, shared } from "../support/adapter.mjs";
import { emitClient, frameModule } from "../support/boundary/frame.mjs";
import { temporaryDirectory } from "../support/temporary.mjs";
import * as api from "@tsonic/rust";
import { sourceProject } from "../support/adapter.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { runtime, application, build, execute, runClient } from "../support/build.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { emit, checkClient } from "./source.mjs";

test("a method independent of a nested native field keeps one receiver", () => {
    const { project, diagnostic } = emit(
        'import { Atomic } from "common:atomic";\n' +
            'import { Copy } from "lang:capabilities";\n' +
            "class Counter<T extends Copy> {\n" +
            "    word: Atomic<T>; label: string;\n" +
            '    constructor(value:T) { this.word=new Atomic<T>(value); this.label="counter"; }\n' +
            "    readLabel():string { return this.label.clone(); }\n" +
            "}\n" +
            "export function small(n:int32):string { return new Counter<int32>(n).readLabel(); }\n" +
            "export function large(n:uint64):string { return new Counter<uint64>(n).readLabel(); }",
    );
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.equal(text.match(/\bstruct Counter\w*\s*</g)?.length, 1);
    assert.equal(text.match(/\bfn read_label\w*\(/g)?.length, 1);
    checkClient(project, 'assert_eq!(library::small(1), "counter"); assert_eq!(library::large(1), "counter");');
});

test("a string read leaves the independent value type open", () => {
    const { project, diagnostic } = emit(`
        class Lookup<K, V> {
            value: V;
            constructor(value: owned<V>) { this.value = move(value); }
            probe(key: K): int32 { return 42; }
        }
        export function narrow(key: string, value: int32): int32 {
            return new Lookup<string, int32>(value).probe(key);
        }
        export function wide(key: string, value: int64): int32 {
            return new Lookup<string, int64>(value).probe(key);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    const body = project.files.find(file => file.path === "app/main.rs").text;
    checkReadParameters(body, [["Lookup::probe", 0]], { "Lookup::new": 0, "Lookup::probe": 0, narrow: 0, wide: 0 });
    assert.equal((code.match(/fn probe\b/g) ?? []).length, 1);
    assert.match(code, /fn probe<ReadT: \?Sized>\([^{}]*key: &ReadT[^{}]*T: std::borrow::Borrow<ReadT>/);
    assert.doesNotMatch(code, /ReadT: (?:Clone|ToOwned)|\.to_owned\(\)/);
    checkClient(project, 'assert_eq!(library::narrow("a", 1), library::wide("b", 2));');
});

test("map updates check the actual key and evaluate the fallback only on a miss", () => {
    const { project, diagnostic } = emit(`import { Map } from "common:collections";

function read(fail: boolean): int32 { if (fail) throw new Error("fallback"); return 7; }
export function run(k: int32, other: int32, fail: boolean): int32 {
    let m = new Map<int32, int32>();
    m.set(k, (m.get(k) ?? 7) + 2);
    m.set(other, (m.get(k) ?? 7) + 2);
    m.set(k, (m.get(k + 1) ?? read(fail)) + 2);
    return (m.get(k) ?? 0) * 100 + (m.get(other) ?? 0);
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::run(4, 5, true).unwrap(), 1311);
    assert_eq!(library::run(4, 6, false).unwrap(), 911);
    assert_eq!(library::run(4, 4, false).unwrap(), 909);
    assert!(library::run(4, 6, true).is_err());
}`,
    );
});

test("an exported view preserves the lifetime of a copied scalar provider", () => {
    const { project, diagnostic } = emit(`
class View { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export function view(x: int32): origins<View, x> { return new View(x); }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /<'a>\(a0: &'a i32\).*Borrowed<'a,/);
    assert.match(root, /::view\(\*a0\)/);
});

test("a consuming interface method transfers the boxed receiver once", () => {
    const { project, diagnostic } = emit(`
interface Sink { take(this: owned<this>): int32; }
class Item implements Sink {
    take(this: owned<Item>): int32 { return 1; }
}
export function consume(s: owned<Sink>): int32 { return move(s).take(); }
export function run(): int32 { return consume(new Item()); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(text, /fn take\(self: Box<Self>\)/);
    assert.match(text, /Item::take\(\*self\)/);
});

test("a separate Rust caller constructs a public record and implements an interface", () => {
    const source = `
export type Row = { grams: uint32 };
export type Label = { grams: uint32 };
export interface Sink { take(this: owned<this>): int32; }
export class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function weigh(value: Row): Label { return {grams: value.grams}; }
export function boxValue(value: Box): int32 { return value.n; }
export function consume(s: owned<Sink>): int32 { return move(s).take(); }`;
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use library::types::{Row, Label, Sink};
use tsonic_runtime::{Owned, Failure};
struct Value(i32);
impl Sink for Value {
    fn take(self: Box<Self>) -> Result<i32, Failure> { Ok(self.0) }
    fn end(self: Box<Self>) -> Result<(), Failure> { Ok(()) }
}
fn main() -> std::process::ExitCode {
    tsonic_runtime::start::plain(|| {
        let input = Row::new(41);
        let output: Label = library::weigh(&input);
        assert_eq!(*output.get_grams(), 41);
        let sink: Box<dyn Sink> = Box::new(Value(42));
        assert_eq!(library::consume(Owned::new(sink, |s| s.end()))?, 42);
        let _: fn(&library::types::Box) -> i32 = library::box_value;
        Ok(())
    })
}
`,
    );
});

test("an earlier unrelated entry does not rename public functions, records or closed applications", () => {
    const base = `
export class Parcel<T> { value:T; constructor(value:owned<T>){ this.value=move(value); } }
export type Weight = { grams: uint32 };
export function grams(value: Weight): uint32 {return value.grams;}
export function width(value: {width:int32}): int32 {return value.width;}
export function small(value: Parcel<int32>): int32 {return value.value;}
export function large(value: Parcel<int64>): int64 {return value.value;}
export function match(): int32 {return 1;}`;
    const projects = [base, "export function extra(r:{zone:string}): string {return r.zone.clone();}\n" + base].map(
        source => {
            const { project, diagnostic } = emit(source);
            assert.equal(diagnostic, null);
            return project;
        },
    );
    const [original, extended] = projects.map(({ manifest }) =>
        Object.fromEntries(manifest.exports.map(e => [e.name, [e.symbol, ...e.types]])),
    );
    for (const [name, entry] of Object.entries(original)) {
        assert.deepEqual(extended[name], entry);
    }
    assert.equal(original.match[0], "r#match");
    assert.match(original.grams[1], /::types::Weight$/);
    assert.match(original.width[1], /::types::RecordWidth$/);
    assert.match(original.small[1], /::types::app::main::Parcel<i32>$/);
    assert.match(original.large[1], /::types::app::main::Parcel<i64>$/);
    assert.notEqual(original.small[1], original.large[1]);
    const parameter = name => "library::types::" + original[name][1].split("::types::")[1];
    const client = `
fn main() {
    assert_eq!(library::r#match(), 1);
    assert_eq!(library::grams(&library::types::Weight::new(42)), 42);
    let _: fn(&${parameter("width")}) -> i32 = library::width;
    let _: fn(&${parameter("small")}) -> i32 = library::small;
    let _: fn(&${parameter("large")}) -> i64 = library::large;
}`;
    for (const project of projects) {
        runClient(project, client);
    }
});

test("public aliases take precedence over the helpers of a tagged union", () => {
    const source = `
export type Choice = int32 | string;
export type ChoiceLoan = { n: int32 };
export function f(x: Choice, y: ChoiceLoan): int32 { return y.n; }`;
    const client = `
use library::types::{Choice, ChoiceLoan};
fn main() {
    let _ = std::mem::size_of::<Choice>();
    let _ = library::f;
    let item = ChoiceLoan::new(42);
    assert_eq!(*item.get_n(), 42);
}`;
    for (const prefix of ["", "export function extra(): int32 { return 1; }\n"]) {
        const { project, diagnostic } = emit(prefix + source);
        assert.equal(diagnostic, null);
        const item = project.manifest.exports.find(entry => entry.name === "f");
        assert.equal(item.symbol, "f");
        assert.ok(item.types.some(name => name.endsWith("::types::ChoiceLoan")));
        runClient(project, client);
    }
});

test("a repeated selection reports the second position and emits nothing", () => {
    const source = sourceProject(false);
    api.addModule(source, "project", "main.ts", Buffer.from("export function f(): void {}"));
    api.addRoot(source, "project", "main.ts");
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.selectEntry(options, 0);
    api.selectEntry(options, 0);
    const { project, diagnostic } = emitClient(assembly, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_EXPORT");
    assert.match(diagnostic.message, /repeat|duplicate/i);
    assert.match(diagnostic.message, /\b1\b/);
});

test("module collisions qualify public types and functions and preserve a re-export", () => {
    const source = sourceProject(false);
    api.addModule(source, "project", "row.ts", Buffer.from("export type Row = { count:int32 };"));
    for (const path of ["left.ts", "right.ts"]) {
        const alias =
            path === "left.ts"
                ? `
import type { Row } from "./row";
export type { Row as Label } from "./row";
export function count(value:Row):int32 {return value.count;}`
                : "";
        api.addModule(
            source,
            "project",
            path,
            Buffer.from(`
${alias}
export class Box { n:int32; constructor(n:int32){this.n=n;} }
export function read(value:Box):int32 {return value.n;}`),
        );
        api.addRoot(source, "project", path);
    }
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.programEntries(assembly.program).forEach((_, i) => api.selectEntry(options, i));
    const { project, diagnostic } = emitClient(assembly, options);
    assert.equal(diagnostic, null);
    const exports = Object.fromEntries(project.manifest.exports.map(e => [e.symbol, e.types[0]]));
    assert.match(exports.count, /::types::Label$/);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::count(&library::types::Label::new(9)), 9);
    let _: fn(&library::types::left::Box) -> i32 = library::left::read;
    let _: fn(&library::types::right::Box) -> i32 = library::right::read;
}`,
    );
    for (const path of ["left", "right"]) {
        assert.ok(exports[path + "::read"].endsWith("::types::" + path + "::Box"), JSON.stringify(exports));
    }
});

test("public sequences use aliases of the runtime type", () => {
    const { project, diagnostic } = emit(`import { Sequence, AsyncSequence } from "lang:sequences";

export type Steps = Sequence<int32>;
export function* values(): Steps {yield 1;}
export async function* later(): AsyncSequence<int32> {yield 2;}`);
    assert.equal(diagnostic, null);
    const text = project.files.find(f => f.path === "lib.rs").text;
    assert.match(text, /pub type Steps = tsonic_runtime::sequence::Sequence<i32>;/);
    assert.match(text, /pub type AsyncSequence = tsonic_runtime::sequence::AsyncSequence<i32>;/);
    assert.equal(project.manifest.types.filter(e => e.category === "sequence").length, 2);
});

test("selected public cases refuse kernels and preserve Rust wrapper types and cleanup reach", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases, projectOf } = await shared("read.mjs");
    const { build } = await shared("current.mjs");
    const cases = [
        "modules/kernels/barriers:captured-choice",
        "concurrency/sequences/results-without-values:generator-of-an-interface-gives-nothing",
        "concurrency/sequences/results-without-values:async-generator-of-an-interface-gives-an-error",
    ];
    for (const { name, content } of await readCases(cases)) {
        const { assembly, diagnostics } = api.checkSource(build(caseApi, { ...projectOf(content), library: true }));
        assert.ok(assembly, JSON.stringify(diagnostics));
        const options = api.createOptions();
        const index = api.programEntries(assembly.program).findIndex(e => e.name === "run");
        assert.ok(index >= 0, name);
        api.selectEntry(options, index);
        const { project, diagnostic } = emitClient(assembly, options);
        if (name.startsWith("modules/")) {
            assert.equal(diagnostic.code, "RUST_LINK");
            assert.match(diagnostic.message, /GPU/);
            assert.equal(diagnostic.site.source, "entry.ts");
            continue;
        }
        assert.equal(diagnostic, null, name);
        const file = path => project.files.find(f => f.path === path).text;
        const sequence = name.includes("async-generator") ? "AsyncSequence" : "Sequence";
        assert.ok(
            file("lib.rs").includes(
                "pub type " + sequence + " = tsonic_runtime::sequence::" + sequence + "<::std::boxed::Box<dyn ",
            ),
        );
    }
});

test("a nullable interface receiver uses the typed Rust trait reference", () => {
    const { project, diagnostic } = emit(`
interface Reader { read(): int32; }
export function run(value: Reader | null): int32 {
    if (value === null) return 0;
    return value.read();
}`);
    assert.equal(diagnostic, null);
    const file = project.files.find(f => f.path === "lib.rs");
    assert.match(file.text, /Option<&\(dyn .* \+ 'static\)>/);
});

test("an upgrade of a generic weak reference produces no release for the borrowed input", () => {
    const { project, diagnostic } = emit(`
import { Weak } from "common:rc";
function alive<T>(source: Weak<T>): boolean { return source.upgrade() !== null; }
export function weak(source: Weak<int32>): boolean { return alive<int32>(source); }`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /pub fn weak\(source: &/);
    assert.doesNotMatch(code, /(?:let _released = |Release::release\(|try_release\()source\b/);
});

test("loan union inputs and their variant table use the same public path", () => {
    const { project, diagnostic } = emit("export function run(value: int32 | string): int32 { return 1; }");
    assert.equal(diagnostic, null);
    const type = project.manifest.exports[0].types[0];
    const arms = project.files.flatMap(file => file.variants).filter(arm => type.includes(arm.owner + "<"));
    assert.equal(arms.length, 2, type);
    assert.match(arms[0].owner, /^crate::types::(?:Int32OrString|StringOrInt32)Loan$/);
});

test("Rust normalization cannot merge two source names or the escape prefix", () => {
    const { project, diagnostic } = emit(String.raw`
export function é():int32 { return 1; }
export function e\u0301():int32 { return 2; }
export function ts0_101_769_():int32 { return 3; }
export function q\u0301():int32 { return 4; }
export function 𐐀():int32 { return 5; }`);
    assert.equal(diagnostic, null);
    const symbols = project.manifest.exports.map(row => row.symbol);
    assert.deepEqual(symbols.slice(0, 2), ["é", "e_"]);
    assert.equal(new Set(symbols.map(s => s.normalize("NFC"))).size, 5);
    assert.equal(symbols[3], "q\u0301");
    assert.equal(symbols[4], "𐐀");
    assert.match(project.files.find(f => f.path === "lib.rs").text, /#!\[allow\(uncommon_codepoints\)\]/);
    const ascii = emit("export function count():int32 {return 1;}").project;
    assert.doesNotMatch(ascii.files.find(f => f.path === "lib.rs").text, /uncommon_codepoints/);
});

test("an explicit receiver inline mark suppresses the automatic hint", () => {
    const { project, diagnostic } = emit(`import { attr, inline } from "lang:attributes";

attr({ get: inline });
class Count { get():int32 {return 1;} }
export function run():int32 {return new Count().get();}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(f => f.text).join("");
    assert.match(code, /#\[inline\]\s+pub\(crate\) fn get\(/);
    assert.doesNotMatch(code, /#\[inline\]\s+#\[inline/);
});

test("an exported task finishes its initial read at call and stays on its loop thread", () => {
    const { project, diagnostic } = emitText(`
        export async function bytes(s: string): Task<uint32> { return s.byteCount(); }
        export async function identity(n: int32): Task<int32> { return n; }
    `);
    assert.equal(diagnostic, null);
    const dir = temporaryDirectory("rust-future-");
    for (const file of project.files) {
        const path = join(dir, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text + (file.path === "lib.rs" && !project.frame ? frameModule : ""));
    }
    writeFileSync(
        join(dir, "Cargo.toml"),
        `[package]
name = "exports"
edition = "2024"
version = "0.1.0"
[lib]
path = "lib.rs"
[[bin]]
name = "client"
path = "main.rs"
[dependencies]
tsonic_runtime = { path = ${JSON.stringify(runtime)} }
`,
    );
    stagePlatform(dir, runtime);
    const client = (code, action) => {
        writeFileSync(join(dir, "main.rs"), code);
        return execute(dir, "cargo", [action, "--bin", "client", "--offline", "--quiet"]);
    };
    const run = client(
        `
fn main() {
    let s = String::from("a😀");
    exports::case_driver::finish(async {
        use tsonic_runtime::task::Delivery;
        assert!(matches!(exports::bytes(&s)?.wait().await, Delivery::Delivered(5)));
        Ok(())
    }).unwrap();
}`,
        "run",
    );
    assert.equal(run.status, 0, run.stderr);
    const released = client(
        `
fn main() {
    exports::case_driver::finish(async {
        use tsonic_runtime::task::Delivery;
        let handle = { let s = String::from("local"); exports::bytes(&s)? };
        assert!(matches!(handle.wait().await, Delivery::Delivered(5)));
        Ok(())
    }).unwrap();
}`,
        "run",
    );
    assert.equal(released.status, 0, released.stderr);
    const sent = client(
        `
fn send<T: Send>(_: T) {}
fn main() { send(exports::identity(3)); }`,
        "check",
    );
    assert.notEqual(sent.status, 0);
    assert.match(sent.stderr, /E0277[\s\S]*cannot be sent between threads/);
});

test("kernel demand names the first selected launch before Rust provider lookup", async () => {
    const { shared } = await import("../support/adapter.mjs");
    const { readCases, projectOf } = await shared("read.mjs");
    const { build } = await shared("current.mjs");
    const [{ content }] = await readCases(["modules/kernels/calls:two-arrows"]);
    const modules = content.modules.map(row =>
        row.module === "entry.ts" ? { ...row, text: row.text + "\nexport function cpu(): int32 { return 23; }" } : row,
    );
    const first = modules.find(row => row.module === "entry.ts").text.indexOf("each(i");
    assert.ok(first >= 0);
    const { assembly, diagnostics } = api.checkSource(
        build(caseApi, { ...projectOf({ ...content, modules }), library: true }),
    );
    assert.ok(assembly, JSON.stringify(diagnostics));
    const names = api.programEntries(assembly.program).map(entry => entry.name);
    for (const testBuild of [false, true]) {
        const select = name => {
            const options = api.createOptions();
            options.test = testBuild;
            api.selectEntry(options, names.indexOf(name));
            return emitClient(assembly, options);
        };
        const cpu = select("cpu");
        assert.equal(cpu.diagnostic, null);
        assert.ok(cpu.project);
        const { diagnostic, project } = select("run");
        assert.equal(project, null);
        assert.equal(diagnostic.code, "RUST_LINK");
        assert.match(diagnostic.message, /GPU/);
        assert.equal(diagnostic.site.source, "entry.ts");
        assert.equal(diagnostic.site.instance, "app");
        assert.equal(diagnostic.site.start, first);
    }
});

test("a chain keeps later tests after the preceding false edge and rejoins once", () => {
    const { project, diagnostic } = emit(`
function later(k: int32): boolean {
    if (k === 0 || k === 3) throw new Error("late");
    return k === 1;
}
export function pick(k: int32): int32 {
    let value: int32 = 0;
    if (k === 0) value = 99;
    else if (later(k)) value = 42;
    else value = 5;
    return value + 1;
}`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(
        body,
        /if k == 0 \{\s*value = 99i32;\s*\} else if later\(k\)\? \{\s*value = 42i32;\s*\} else \{\s*value = 5i32;/,
    );
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::pick(0).unwrap(), 100);
    assert_eq!(library::pick(1).unwrap(), 43);
    assert_eq!(library::pick(2).unwrap(), 6);
    assert!(library::pick(3).is_err());
}`,
    );
});

test("an earlier class preserves the public value and loan arms of a union", () => {
    const source = `
export class Circle { n: int32; constructor(n: int32) { this.n = n; } }
export type Item = Circle | string | int32;
export function make(n: int32): Item { return n; }
export function read(x: Item): int32 { if (is<int32>(x)) return x; return 0; }`;
    const before = `
export class Earlier { v: string; constructor(v: string) { this.v = v; } }
export function extra(x: Earlier): boolean { return false; }`;
    const client = `
use library::types::{Item, ItemLoan};
fn main() {
    let Item::Int32(n) = library::make(42) else { panic!("wrong variant") };
    assert_eq!(n, 42);
    let _ = Item::Int32(n);
    let _ = ItemLoan::Int32(n);
}`;
    let parts;
    for (const prefix of ["", before]) {
        const { project, diagnostic } = emit(prefix + source);
        assert.equal(diagnostic, null);
        const item = project.manifest.types.find(row => row.name === "Item");
        parts ??= item.parts;
        assert.deepEqual(item.parts, parts);
        assert.deepEqual([...parts].sort(), ["Circle", "Int32", "String"]);
        for (const name of parts) {
            for (const owner of ["Item", "ItemLoan"]) {
                const found = project.files
                    .flatMap(file => file.variants)
                    .filter(v => v.owner === "crate::types::" + owner && v.name === name);
                assert.equal(found.length, 1, name);
            }
        }
        runClient(project, client);
    }
});

test("absence, void and a diverging result have distinct Rust types", () => {
    const { project, diagnostic } = emit(`
export function absent(): null { return null; }
export function nothing(): void {}
export function forever(): never { return forever(); }
`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use core::convert::Infallible;
fn main() {
    let _: fn() -> Infallible = library::forever;
    let _: () = library::nothing();
    let value: Option<Infallible> = library::absent();
    assert!(value.is_none());
}`,
    );
});

test("a public change borrows a view without consuming its stored loan", () => {
    const { project, diagnostic } = emit(`
class View {
    text: borrow<string, a>;
    n: int32;
    constructor(a: string) { this.text = a; this.n = 0; }
}
export function make(a: string): origins<View, a> { return new View(a); }
export function inc(v: mut<View>): int32 { v.n += 1; return v.n; }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    let text = String::from("example");
    let mut v = library::make(&text);
    assert_eq!(library::inc(&mut v), 1);
    assert_eq!(library::inc(&mut v), 2);
}`,
    );
});

test("changing a planned public view twice leaves its one end with the caller", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

class View {
    ends: mut<int32, ends>;
    n: int32;
    constructor(ends: mut<int32>) { this.ends = ends; this.n = 0; }
    @drop close(this: mut<View>): void { this.ends += 1; }
}
export function make(ends: mut<int32>): origins<View, ends> { return new View(ends); }
export function inc(v: mut<View>): int32 { v.n += 1; return v.n; }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    let mut ends = 0;
    let mut v = library::make(&mut ends);
    assert_eq!(library::inc(&mut v), 1);
    assert_eq!(library::inc(&mut v), 2);
    v.release().unwrap();
    assert_eq!(ends, 1);
}`,
    );
});

test("a finish duty warns through the public re-export and a consuming call satisfies it", () => {
    const { project, diagnostic } = emitText(`import { finish } from "lang:classes";

class Work {
    n: int32;
    constructor() { this.n = 1; }
    @finish end(this: owned<Work>): void {}
}
export function make(): Work { return new Work(); }
export function closeWork(w: owned<Work>): void { move(w).end(); }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
#![deny(unused_must_use, unfulfilled_lint_expectations)]
#[expect(unused_must_use)]
fn ignores_result() { library::make(); }
fn main() {
    let _ = ignores_result as fn();
    library::close_work(library::make());
}`,
    );
});

test("equal module paths in different packages qualify only the repeated public items", async () => {
    const { build } = await shared("current.mjs");
    const { projectOf } = await shared("read.mjs");
    const source = build(
        caseApi,
        projectOf({
            modules: [],
            roots: [],
            library: true,
            ambient: { alpha: ["lang:all"], beta: ["lang:all"] },
        }),
    );
    for (const [instance, path, value] of [
        ["alpha", "common", 10],
        ["beta", "common", 20],
        ["alpha", "other", 30],
    ]) {
        const extra = value === 10 ? "export function unique(): int32 { return 1; }" : "";
        api.addModule(
            source,
            instance,
            path,
            Buffer.from(`
export class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function read(b: Box): int32 { return b.n; }
export function main(): int32 { return ${value}; }
${extra}`),
        );
        api.addRoot(source, instance, path);
    }
    const { assembly, diagnostics } = api.checkSource(source);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const ids = [...api.programEntries(assembly.program).keys()];
    for (const order of [ids, ids.toReversed()]) {
        const options = api.createOptions();
        for (const i of order) {
            api.selectEntry(options, i);
        }
        const { project, diagnostic } = emitClient(assembly, options);
        assert.equal(diagnostic, null);
        assert.deepEqual(project.manifest.exports.map(e => e.symbol).sort(), [
            "alpha::common::main",
            "alpha::common::read",
            "beta::common::main",
            "beta::common::read",
            "other::main",
            "other::read",
            "unique",
        ]);
        runClient(
            project,
            `
use library::{types, alpha::common as a, beta::common as b};
fn main() {
    let _: fn(&types::alpha::common::Box) -> i32 = a::read;
    let _: fn(&types::beta::common::Box) -> i32 = b::read;
    let _: fn(&types::other::Box) -> i32 = library::other::read;
    assert_eq!((a::main(), b::main(), library::other::main(), library::unique()), (10, 20, 30, 1));
}`,
        );
    }
});

test("an interface read stays a trait reference when an implementation stores a loan", () => {
    const { project, diagnostic } = emit(`import { drop } from "lang:classes";

export interface Part { value(): int32; }
class View implements Part {
    n: mut<int32>;
    constructor(n: mut<int32>) { this.n = n; }
    value(): int32 { return this.n; }
    @drop end(this: mut<View>): void { this.n += 1; }
}
export function read(part: Part): int32 { return part.value(); }
export function run(): int32 {
    let n: int32 = 1;
    { const part: Part = new View(n); read(part); }
    return n;
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
use library::types::Part;
use tsonic_runtime::Failure;
struct Value;
impl Part for Value {
    fn value(&self) -> Result<i32, Failure> { Ok(41) }
    fn end(self: Box<Self>) -> Result<(), Failure> { Ok(()) }
}
fn main() {
    library::case_driver::finish(async {
        assert_eq!(library::read(&Value)?, 41);
        assert_eq!(library::run()?, 2);
        Ok(())
    }).unwrap();
}`,
    );
});

test("only direct self calls allow the Rust recursion lint, at any result type", () => {
    const { project, diagnostic } = emit(`
export function f(): int32 { return f(); }
export function fail(): never { throw new Error("stop"); }
export function g(): int32 { return f(); }`);
    assert.equal(diagnostic, null);
    const module = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(module.match(/allow\(unconditional_recursion\)/g)?.length, 1, module);
    runClient(project, "fn main() { assert!(library::fail().is_err()); }");
});

test("a native client can use two public roots with the same dashed leaf", () => {
    const input = sourceProject(false);
    for (const [path, value] of [
        ["left/pair-index.ts", 10],
        ["right/pair-index.ts", 20],
    ]) {
        api.addModule(input, "project", path, Buffer.from(`export function read(): int32 { return ${value}; }`));
        api.addRoot(input, "project", path);
    }
    const { assembly, diagnostics } = api.checkSource(input);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.programEntries(assembly.program).forEach((_, index) => api.selectEntry(options, index));
    const { project, diagnostic } = emitClient(assembly, options);
    assert.equal(diagnostic, null);
    assert.deepEqual(project.manifest.exports.map(e => e.symbol).sort(), [
        "left::pair_index::read",
        "right::pair_index::read",
    ]);
    for (const parent of ["left", "right"]) {
        assert.ok(project.manifest.files.includes(`project/${parent}_directory/pair_index.rs`));
    }
    runClient(
        project,
        `fn main() {
        assert_eq!(library::left::pair_index::read(), 10);
        assert_eq!(library::right::pair_index::read(), 20);
    }`,
    );
});

test("different public roots cannot silently share a normalized Rust module path", () => {
    const input = sourceProject(false);
    for (const path of ["pair-index.ts", "pair_index.ts"]) {
        api.addModule(input, "project", path, Buffer.from("export function read(): int32 { return 1; }"));
        api.addRoot(input, "project", path);
    }
    const { assembly, diagnostics } = api.checkSource(input);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.programEntries(assembly.program).forEach((_, index) => api.selectEntry(options, index));
    const { project, diagnostic } = emitClient(assembly, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "RUST_LINK");
    assert.match(diagnostic.message, /pair-index/);
    assert.match(diagnostic.message, /pair_index/);
});

test("a selected file declares its own directory children with and without target style", () => {
    const input = sourceProject(false);
    for (const [path, source] of [
        [
            "root.ts",
            'import { measure } from "./ast"; import { weight } from "./ast/treeNode/weight"; export function run(): int32 { return measure() + weight(); }',
        ],
        ["ast.ts", 'import { value } from "./ast/treeNode"; export function measure(): int32 { return value(); }'],
        [
            "ast/treeNode.ts",
            'import { weight } from "./treeNode/weight"; export function value(): int32 { return weight(); }',
        ],
        ["ast/treeNode/weight.ts", "export function weight(): int32 { return 21; }"],
    ]) {
        api.addModule(input, "project", path, Buffer.from(source));
    }
    api.addRoot(input, "project", "root.ts");
    const { assembly, diagnostics } = api.checkSource(input);
    assert.ok(assembly, JSON.stringify(diagnostics));
    for (const styled of [true, false]) {
        const options = api.createOptions();
        options.styleNames = styled;
        api.selectEntry(options, 0);
        const { project, diagnostic } = emitClient(assembly, options);
        assert.equal(diagnostic, null);
        const node = styled ? "tree_node" : "treeNode";
        const source = path => project.files.find(file => file.path === path).text;
        assert.ok(source("project/ast.rs").includes(`#[path = "ast/${node}.rs"] pub(crate) mod ${node};`));
        assert.ok(source(`project/ast/${node}.rs`).includes(`#[path = "${node}/weight.rs"] pub(crate) mod weight;`));
        assert.ok(project.manifest.files.includes(`project/ast/${node}/weight.rs`));
        runClient(project, "fn main() { assert_eq!(library::run(), 42); }");
    }
});

test("aliases in a consumer leave an open generic in its declaring module", () => {
    const input = sourceProject(true);
    const modules = {
        "base/identity.ts":
            "export class Id<T> { readonly position: int32; constructor(n: int32) { this.position = n; } }",
        "above.ts": [
            'import { Id } from "./base/identity";',
            "export type TextId = Id<string>;",
            "export type CountId = Id<int32>;",
            "export function add(a: TextId, b: CountId): int32 { return a.position + b.position; }",
        ].join("\n"),
        "main.ts": [
            'import { Id } from "./base/identity";',
            'import { add } from "./above";',
            "export function main(): void { const total = add(new Id<string>(3), new Id<int32>(4)); }",
        ].join("\n"),
    };
    for (const [path, text] of Object.entries(modules)) {
        api.addModule(input, "project", path, Buffer.from(text));
    }
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const definitions = project.files.filter(file => /\bstruct (?:TextId|CountId|Id)</.test(file.text));
    assert.deepEqual(
        definitions.map(file => file.path),
        ["project/base/identity.rs"],
    );
    assert.match(definitions[0].text, /\bstruct Id</);
    const above = project.files.find(file => file.path === "project/above.rs").text;
    assert.match(above, /pub type TextId = Id<String>;/);
    assert.match(above, /pub type CountId = Id<i32>;/);
    assert.match(above, /fn add\(a: &?TextId, b: &?CountId\)/);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("one private alias stays in its module and duplicate applications keep the nominal path", () => {
    const input = sourceProject(true);
    const modules = {
        "key.ts": "export class Key<T> { readonly n:int32; constructor(n:int32){this.n=n;} }",
        "local.ts": [
            'import { Key } from "./key";',
            "type Label = Key<string>;",
            "type Count = Key<int32>;",
            "type Amount = Key<int32>;",
            "export function score(label: Label, count: Count, amount: Amount):int32 {",
            "    return label.n+count.n+amount.n;",
            "}",
        ].join("\n"),
        "main.ts": [
            'import { Key } from "./key";',
            'import { score } from "./local";',
            "function total(label: Key<string>):int32 {return score(label,new Key<int32>(1),new Key<int32>(2));}",
            'export function main():void { if(total(new Key<string>(39))!==42) throw new Error("total"); }',
        ].join("\n"),
    };
    for (const [path, text] of Object.entries(modules)) {
        api.addModule(input, "project", path, Buffer.from(text));
    }
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const local = project.files.find(file => file.path === "project/local.rs").text;
    const main = project.files.find(file => file.path === "project/main.rs").text;
    assert.match(local, /pub type Label = Key<String>;/);
    assert.match(local, /label: &?Label/);
    assert.match(local, /count: &?Key<i32>/);
    assert.match(local, /amount: &?Key<i32>/);
    assert.doesNotMatch(local, /\b(?:Count|Amount)\b/);
    assert.match(main, /label: &?Key<String>/);
    assert.doesNotMatch(main, /\bLabel\b/);
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("version sorted imports wrap packed members within the source line width", () => {
    const input = sourceProject(true);
    const names = [
        "counter10",
        "counter2",
        "counter1",
        "totalForTheFirstCase",
        "totalForTheSecondCase",
        "totalForTheThirdCase",
        "totalForTheFourthCase",
    ];
    const helpers = names.map(name => "export function " + name + "():int32 {return 1;}").join("\n");
    api.addModule(input, "project", "helpers.ts", Buffer.from(helpers));
    const main = [
        "import { " + names.join(", ") + ' } from "./helpers";',
        "export function main():void {",
        "    if (" + names.map(name => name + "()").join(" + ") + ' !== 7) throw new Error("total");',
        "}",
    ].join("\n");
    api.addModule(input, "project", "main.ts", Buffer.from(main));
    api.addRoot(input, "project", "main.ts");
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const { project, diagnostic } = api.emitRust(checked.assembly, api.createOptions());
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "project/main.rs").text;
    const group = /use crate::helpers::\{([^}]+)\};/.exec(text)?.[1];
    assert.ok(group, text);
    assert.match(group, /^\n    counter_?1, counter_?2, counter_?10, /);
    assert.ok(group.trimEnd().endsWith(","));
    assert.ok(group.split("\n").every(line => line.length <= 100));
    const folder = application(project);
    const result = execute(folder, build(folder, false), []);
    assert.equal(result.status, 0, result.stderr);
});

test("map storage shares one row family and preserves the key and value roles", () => {
    const { project, diagnostic } = emit(`import { Map } from "common:collections";
export function run(key: string, number: int32): boolean {
    let numbers = new Map<string, int32>();
    let names = new Map<int32, string>();
    let words = new Map<string, string>();
    let pairs = new Map<int32, int32>();
    numbers.set(key, number);
    names.set(number, key);
    words.set(key, "before");
    pairs.set(number, 37);
    const previous = words.replace(key, "after");
    const removed = names.remove(number);
    if ((previous ?? "") !== "before" || removed === null || removed !== key || names.containsKey(number)) return false;
    const result = (numbers.get(key) ?? 0) === number && (words.get(key) ?? "") === "after" && (pairs.get(number) ?? 0) === 37;
    pairs.clear();
    return result && pairs.len() === 0;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files
        .filter(file => file.path.endsWith(".rs"))
        .map(file => file.text)
        .join("\n");
    for (const name of ["Map", "Order", "Rows"]) {
        const definitions = [...code.matchAll(new RegExp("pub struct " + name + "\\w*[^\\n{]*", "g"))];
        assert.deepEqual(
            definitions.map(match => match[0].trim()),
            [`pub struct ${name}<T, U>`],
        );
    }
    assert.match(code, /data: Block<(?:\w+::)*Row<T, U>>/);
    assert.equal(code.match(/pub struct Row<T, U>/g)?.length, 1);
    const rows = project.files.find(file => file.path.endsWith("/collections/rows.rs")).text;
    for (const method of ["clear", "close", "last", "rest"]) {
        assert.equal(rows.match(new RegExp("\\bfn " + method + "\\b", "g"))?.length, 1, method);
    }
    assert.match(code, /pub struct Row<T, U> \{[^}]*key: T,[^}]*value: U,/);
    assert.equal(code.match(/pub trait ReadForm\b/g)?.length, 1);
    assert.match(code, /impl ReadForm for String \{\s*type View = str;/);
    assert.match(code, /impl ReadForm for i32 \{\s*type View = i32;/);
    assert.match(code, /fn set\([^{}]*key: &T::View/);
    assert.doesNotMatch(code, /Clone::clone\(&\*key\)|fn (?:find|set|remove)<ReadT/);
    runClient(
        project,
        `fn main() {
        assert!(library::run("word", 42).unwrap());
        assert!(library::run("", -4).unwrap());
    }`,
    );
});
