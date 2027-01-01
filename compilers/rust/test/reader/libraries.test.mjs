import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { commandSources, compilerImports } from "../../build/command-package.mjs";
import { bootstrap } from "../../build/bootstrap.mjs";
import test from "node:test";
import { boundedClient, boundedFixture } from "./bounded.mjs";
import { begin, dependency, documentation, feature, inputs, request } from "../../reader/tool.mjs";
const source = `
pub struct Measure { pub width: i32 }
#[allow(non_snake_case)]
pub fn Measure(width: i32) -> Measure { Measure { width } }
pub type Flags = i16;
pub const BIT: Flags = 0x40;
pub const MAXIMUM: u64 = u64::MAX;
pub fn twice(value: i32) -> i32 { value * 2 }
pub use twice as double;
pub use Pair as Also;
pub mod child { pub fn pick(x: &super::Pair) -> i32 { x.left } }
pub fn length<T>(x: &T) -> usize { std::mem::size_of_val(x) }
pub fn wrap<T>(x: T) -> Option<T> { Some(x) }
pub fn stack<T>(x: T) -> Vec<Option<T>> { vec![Some(x)] }
pub fn take<T: Clone>(x: T) -> T { x }
pub fn apply(f: impl Fn(i32) -> i32, x: i32) -> i32 { f(x) }
#[derive(Copy, Clone)]
pub struct Named { pub r#type: i32 }
pub struct Pair { pub left: i32, pub right: i32 }
pub struct Held<'a, T: 'a>(&'a T);
pub struct Token<T>(std::marker::PhantomData<T>);
impl<T> Copy for Token<T> {}
impl<T> Clone for Token<T> { fn clone(&self) -> Self { *self } }
impl<T> Token<T> {
    pub fn new(value: T) -> Self { drop(value); Self(std::marker::PhantomData) }
    pub fn snapshot(&self, _salt: u32) -> Self { *self }
    pub fn swap(&mut self, other: Self) -> Token<T> { std::mem::replace(self, other) }
    pub fn independent<U>(&self, value: U) -> U { value }
    pub fn view(&self) -> &Self { self }
}
pub struct View<'a> { item: &'a Pair }
pub fn as_view<'a>(x: &'a Pair) -> View<'a> { View { item: x } }
pub struct Both<'a, 'b>(&'a Pair, &'b Pair);
pub fn both<'a, 'b>(x: &'a Pair, y: &'b Pair) -> Both<'a, 'b> { Both(x, y) }
pub fn interval() -> std::ops::Range<usize> { 1..4 }
pub fn count() -> std::num::NonZero<usize> { std::num::NonZero::new(2).unwrap() }
pub fn text(x: &str) -> std::borrow::Cow<'_, str> { std::borrow::Cow::Borrowed(x) }
pub struct Counter(i32);
impl Iterator for Counter { type Item = i32; fn next(&mut self) -> Option<Self::Item> { None } }
impl Pair { pub fn first(&self) -> i32 { self.left } }
pub fn examine(items: &[View<'_>]) -> usize { items.len() }
pub fn exchange(items: &mut [View<'_>]) { items.reverse() }
pub fn tied<'a>(items: &[View<'a>]) -> usize { items.len() }
pub fn refs(items: &[&Pair]) -> usize { items.len() }
pub fn width<B: ?Sized + AsRef<[u8]>>(x: &B) -> usize { x.as_ref().len() }
pub fn fixed<B: AsRef<[u8]>>(x: &B) -> usize { x.as_ref().len() }
pub fn writable<B: ?Sized + AsRef<[u8]>>(x: &mut B) {}
pub fn copied(x: &&i32) -> i32 { **x }
pub fn offsets(i: usize) -> Option<(usize, isize)> { Some((i, -1)) }
pub fn sized<T: ?Sized>(x: &T) -> &T { x }
pub fn maybe(x: &Pair) -> Option<&Pair> { Some(x) }
pub fn maybe_view<'a>(x: &'a Pair) -> Option<View<'a>> { Some(as_view(x)) }
pub fn same(x: &Pair) -> &Pair { x }
pub fn repeated<'a>(x: &'a Pair, _y: &'a Pair) -> &'a Pair { x }
pub fn keep(_x: &'static Pair) {}
pub fn wrong(_x: *const i32) {}
pub fn nested(_x: Option<Option<i32>>) {}
pub fn read(p: impl AsRef<std::path::Path>) -> std::io::Result<String> { std::fs::read_to_string(p) }
pub fn bits(a: &mut [u8], b: usize) -> Option<u8> { a.get(b).copied() }
pub fn direct(v: Vec<String>) -> Vec<String> { v }
pub fn view_words(words: &[String]) -> usize { words.len() }
pub fn edit_words(words: &mut [String]) { for word in words { word.push('!'); } }
pub fn edit_word(word: &mut String) { word.push('!'); }
pub fn read_word(word: &String) -> &String { word }
pub fn view_word(word: &str) -> &str { word }
pub fn maybe_word(word: &str) -> Option<&str> { Some(word) }
pub fn static_word() -> &'static str { "literal" }
pub fn echo_words<T>(words: &[T]) -> usize { words.len() }
pub fn replace_word<T>(word: &mut T, next: T) { *word = next; }
pub fn numbers(a: [i32; 3]) -> (i32, bool) { (a[0], true) }
pub fn iter() -> impl Iterator<Item=i32> { 0..2 }
pub fn values(items: &[i32]) -> impl Iterator<Item=i32> + use<> { 0..items.len() as i32 }
pub fn captures<'a>(items: &'a [i32]) -> impl Iterator<Item=i32> + use<'a> { items.iter().copied() }
pub fn types<T>(items: &[T]) -> impl Iterator<Item=i32> + use<T> { 0..items.len() as i32 }
pub fn retained(items: &[i32]) -> impl Iterator<Item=i32> { items.iter().copied() }
pub fn independent(items: &[i32]) -> impl Iterator<Item=i32> + 'static { 0..items.len() as i32 }
pub async fn later() -> i32 { 1 }
pub enum Value { Empty, Count(i32), Point { x: i32, y: i32 } }
pub enum Direction { Left, Right }
pub trait Length { fn count(&self) -> u32; }
impl Length for Pair { fn count(&self) -> u32 { 2 } }
pub type Alias = Pair;
pub const SIZE: i32 = 4;
pub unsafe fn missing() {}
/// # Safety
/// Supply a positive value.
pub unsafe fn checked(_x: i32) {}
#[cfg(feature = "extra")] #[path = "extra.rs"] pub mod extra;
`;
// The rows of a crate that the application uses by a name.
function crate(folder, alias) {
    return documentation(folder, alias, folder, []);
}

function fixture(enabled = false) {
    const folder = temporaryDirectory("reader test ");
    mkdirSync(join(folder, "src"));
    mkdirSync(join(folder, "math/src"), { recursive: true });
    writeFileSync(join(folder, "src/main.rs"), "fn main() {}");
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[package]
name="app"
version="0.1.0"
edition="2024"
[dependencies]
calc={path="math",package="reader-math",features=${enabled ? '["extra"]' : "[]"}}
`,
    );
    writeFileSync(
        join(folder, "Cargo.lock"),
        `version=4
[[package]]
name="app"
version="0.1.0"
dependencies=["reader-math"]
[[package]]
name="reader-math"
version="1.0.0"
`,
    );
    writeFileSync(
        join(folder, "math/Cargo.toml"),
        `[package]
name="reader-math"
version="1.0.0"
edition="2024"
[features]
extra=[]
`,
    );
    writeFileSync(join(folder, "math/src/lib.rs"), source);
    writeFileSync(join(folder, "math/src/extra.rs"), "pub fn available() {}");
    return folder;
}

test("select a renamed dependency by package path and preserve the selected feature", () => {
    const folder = fixture();
    assert.deepEqual(dependency(folder, join(folder, "math")), ["", "calc"]);
    assert.match(feature(folder, "calc", "extra")[0], /feature extra/);
    assert.match(crate(folder, "reader_math")[0], /direct dependency/);
    const enabled = fixture(true);
    assert.deepEqual(feature(enabled, "calc", "extra"), ["", ""]);
    const rows = crate(enabled, "calc");
    assert.equal(rows[0], "");
    assert.ok(rows.includes("available"));
});

test("a library checked at its own root reads the public Cargo target with its selected dependencies", () => {
    const folder = fixture(true);
    const link = join(folder, "self");
    symlinkSync(folder, link, "dir");
    assert.deepEqual(dependency(folder, link), ["", "crate"]);
    assert.match(crate(folder, "crate")[0], /No library target/);
    writeFileSync(join(folder, "src/lib.rs"), "pub mod own;");
    writeFileSync(join(folder, "src/own.rs"), "pub fn selected_value() { calc::extra::available(); }");
    begin();
    const rows = crate(folder, "crate");
    assert.equal(rows[0], "");
    assert.ok(rows.includes("selected_value"));
    assert.match(crate(folder, "app")[0], /direct dependency/);
    assert.deepEqual(dependency(folder, join(folder, "math")), ["", "calc"]);
});

test("the invoking workspace member supplies Cargo configuration to each signature read", () => {
    const root = temporaryDirectory("reader workspace ");
    const app = join(root, "app");
    writeFileSync(join(root, "Cargo.toml"), '[workspace]\nmembers=["app","dep"]\nresolver="3"\n');
    for (const name of ["app", "dep"]) {
        mkdirSync(join(root, name, "src"), { recursive: true });
        const manifest = '[package]\nname="' + name + '"\nversion="1.0.0"\nedition="2024"\n';
        writeFileSync(
            join(root, name, "Cargo.toml"),
            manifest + (name === "app" ? '[dependencies]\ndep={path="../dep"}\n' : ""),
        );
    }
    writeFileSync(join(app, "src/lib.rs"), "");
    writeFileSync(join(root, "dep/src/lib.rs"), "#[cfg(test_mode)] pub fn switched() {}\npub fn original() {}");
    execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: app });
    // Each call stands for a command of its own.
    function inspect(visible) {
        begin();
        const rows = crate(app, "dep");
        assert.equal(rows[0], "");
        assert.ok(rows.includes("original"));
        assert.equal(rows.includes("switched"), visible);
        const question = request(app, "dep", app, []);
        assert.equal(question[0], "");
        assert.ok(!question.join("").includes("test_mode"));
        return question.slice(12, 12 + Number(question[11]));
    }
    const first = inspect(false);
    mkdirSync(join(app, ".cargo"));
    const config = join(app, ".cargo/config.toml");
    writeFileSync(config, '[build]\nrustdocflags=["--cfg","test_mode"]\n');
    const enabled = inspect(true);
    assert.notDeepEqual(enabled, first);
    assert.ok(enabled.includes(realpathSync(config)));
    assert.deepEqual(inspect(true), enabled);
    writeFileSync(config, "[build]\nrustdocflags=[]\n");
    assert.deepEqual(inspect(false), enabled);
});

test("the dependency file names each source, and a broken source gives no document", () => {
    const folder = fixture();
    const file = join(folder, "math/src/lib.rs");
    const sources = inputs(folder, "calc", folder, []);
    assert.equal(sources[0], "");
    const own = sources.indexOf("dependencies");
    assert.equal((own - 1) % 3, 0);
    const named = sources[own + 1].split("\n").filter(line => line.endsWith(":"));
    assert.ok(named.map(line => resolve(sources[own + 2], line.slice(0, -1))).includes(file), sources[own + 1]);
    writeFileSync(file, "pub fn changed() {}");
    assert.ok(crate(folder, "calc").includes("changed"));
    writeFileSync(file, "pub fn invalid(");
    assert.notEqual(crate(folder, "calc")[0], "");
    assert.notEqual(inputs(folder, "calc", folder, [])[0], "");
});

test("application probe reads only selected native files and leaves the manifest and lock intact", () => {
    const folder = join(fixture(), "math");
    const lock = 'version=4\n[[package]]\nname="reader-math"\nversion="1.0.0"\n';
    const manifest = readFileSync(join(folder, "Cargo.toml"), "utf8");
    writeFileSync(join(folder, "Cargo.lock"), lock);
    writeFileSync(
        join(folder, "src/render.rs"),
        'pub const VERSION:&str=env!("CARGO_PKG_VERSION"); pub const BASE:&str=env!("CARGO_MANIFEST_DIR"); pub fn half(n:i32)->i32 {n/2}',
    );
    writeFileSync(join(folder, "src/lib.rs"), "not the application");
    const result = documentation(folder, "", folder, ["app_render", "src/render.rs"]);
    assert.equal(result[0], "");
    assert.ok(result.includes("half"));
    assert.equal(readFileSync(join(folder, "Cargo.toml"), "utf8"), manifest);
    assert.equal(readFileSync(join(folder, "Cargo.lock"), "utf8"), lock);
    assert.match(documentation(folder, "", folder, ["bad name", "src/render.rs"])[0], /Invalid native/);
});

test("native inspection selects renamed workspace dependencies, their features, build scripts and a procedural macro", () => {
    const root = temporaryDirectory("rust native workspace ");
    function write(file, content) {
        mkdirSync(join(root, file, ".."), { recursive: true });
        writeFileSync(join(root, file), content);
    }
    const manifest = name => '[package]\nname="' + name + '"\nversion="1.0.0"\nedition="2024"\n';
    write("Cargo.toml", '[workspace]\nmembers=["app","dep","derive"]\nexclude=["ordinary"]\nresolver="3"\n');
    write("dep/Cargo.toml", manifest("dep") + '[features]\ndefault=["wrong"]\nwrong=[]\nright=[]\n');
    write("dep/src/lib.rs", '#[cfg(all(feature="right", not(feature="wrong")))] pub fn selected() {}');
    write("dep/build.rs", "fn main() {}");
    write("ordinary/Cargo.toml", manifest("ordinary") + '[features]\ndefault=["dev"]\ndev=[]\n');
    write("ordinary/src/lib.rs", '#[cfg(not(feature="dev"))] pub struct Normal;');
    write("derive/Cargo.toml", manifest("decoration") + "[lib]\nproc-macro=true\n");
    write(
        "derive/src/lib.rs",
        "extern crate proc_macro; use proc_macro::TokenStream; #[proc_macro_attribute] pub fn keep(_:TokenStream,item:TokenStream)->TokenStream { item }",
    );
    write(
        "app/Cargo.toml",
        manifest("app") +
            '[features]\ndefault=["part"]\npart=[]\n[dependencies]\nrenamed={package="dep",path="../dep",default-features=false,features=["right"]}\ndecoration={path="../derive"}\nordinary={path="../ordinary",default-features=false}\n' +
            '[build-dependencies]\nrenamed={package="dep",path="../dep"}\n[dev-dependencies]\nordinary={path="../ordinary"}\n',
    );
    write("app/src/main.rs", "invalid application");
    write(
        "app/src/native.rs",
        `
        pub const DIR: &str = env!("CARGO_MANIFEST_DIR");
        pub const VERSION: &str = env!("CARGO_PKG_VERSION");
        pub use renamed::selected;
        #[cfg(feature = "part")]
        #[decoration::keep] pub fn through_macro(_: ordinary::Normal) {}
    `,
    );
    const app = join(root, "app");
    execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: app });
    begin();
    const modules = ["app_native", "src/native.rs"];
    const result = documentation(app, "", app, modules);
    assert.equal(result[0], "");
    assert.ok(result.includes("through_macro"));
    const dependency = documentation(app, "renamed", app, []);
    assert.equal(dependency[0], "");
    assert.ok(dependency.includes("selected"));
    const used = inputs(app, "", app, modules);
    assert.equal(used[0], "");
    assert.ok(used.includes("script"));
    assert.ok(used.includes("products"));
});

// Run the reader as a Tsonic client. The installed JS command reads only these modules.
const client = `
import { Set } from "common:collections";
import { Inspections } from "../command/inspection";
import { Reader } from "./describe";
import { closeLink, closeMember } from "./native";
import { Link, Item, Library, InputShape, Crate } from "./links";
import { Origin } from "./loaded";
function packageNames(): void {
    const crate = new Crate("platform-rust", "1.0.0", "sum");
    const a = new Origin("path+file:///one/pkg#1.0.0", crate, "/one");
    const b = new Origin("path+file:///two/pkg#1.0.0", crate, "/two");
    const c = new Origin("registry+https://example.org/index#platform-rust@1.0.0", crate, "");
    if (a.instance("doc") !== "platform-rust@path+file:///one/pkg#1.0.0#doc" ||
        b.instance("doc") !== "platform-rust@path+file:///two/pkg#1.0.0#doc" ||
        a.instance("doc") === b.instance("doc") || a.instance("a") === a.instance("b") ||
        c.instance("doc") !== "platform-rust@registry+https://example.org/index#platform-rust@1.0.0#doc") {
        throw new Error("lost Cargo name or source identity");
    }
    const system = new Origin("core", new Crate("core", "1.98.1", "sum"), "");
    const native = new Origin("path+file:///one/app", null, "/one");
    if (system.instance("doc") !== "core@core#doc" || native.instance("doc") !== "native@path+file:///one/app#doc") {
        throw new Error("wrong standard or application identity");
    }
}
function compareStandard(reader: mut<Reader>): string {
    const requested: string[] = ["read_to_string", "rename"];
    const fs = reader.select(".", "std::fs", requested);
    if (!fs.error.isEmpty()) { throw new Error(fs.error); }
    if (fs.items.len() !== 2 || fs.references.len() !== 0 || fs.forwards.len() !== 0) throw new Error("unneeded rustdoc dependencies");
    let error = "";
    let checked = false;
    for (const item of fs.items) {
        if (item.text === "export declare function read_to_string(path: string): string;") error = item.link.error;
        if (item.name !== "rename") continue;
        if (item.link.parameters.len() !== 0 || item.link.inputs.join(",") !== "string,string"
            || item.link.conversions.join(",") !== "str,str,direct" || item.link.result !== "void"
            || item.link.immediate !== "io") throw new Error("rename signature");
        let facts = new Set<string>();
        for (const fact of item.facts) facts.insert(fact.name + "=" + fact.value);
        if (!facts.contains("fails=yes") || !facts.contains("reenters=no") || !facts.contains("thread=any")
            || !facts.contains("requires=nothing")) throw new Error("rename effects");
        checked = true;
    }
    if (!checked) throw new Error("missing rename");
    const files: string[] = ["Metadata", "FileType", "OpenOptions", "ReadDir", "File"];
    const traits = reader.select(".", "std::fs", files);
    let selected = new Set<string>();
    let entries = false;
    let fromFd = false;
    for (const item of traits.items) {
        if (item.name === "from" && item.owner.endsWith("::File") && item.text.contains("OwnedFd")) {
            if (fromFd || !item.link.path.contains("From<_>>::from")) throw new Error(item.link.path);
            fromFd = true;
        }
        if (item.name === "sequence" && item.owner.contains("ReadDir")) {
            if (item.link.path !== "core::iter::IntoIterator::into_iter" ||
                item.link.conversions.join(",") !== "direct,iterator(item-io(direct))" ||
                !item.link.result.contains("DirEntry")) throw new Error("directory entries " + item.link.conversions.join(","));
            for (const fact of item.facts) if (fact.name === "failslater" && fact.value === "yes") entries = true;
        }
        if (item.name !== "dev" && item.name !== "is_char_device" && item.name !== "custom_flags") continue;
        if (!item.link.path.contains("std::os::unix::fs::") || !selected.insert(item.name)) throw new Error(item.link.path);
    }
    if (!fromFd) throw new Error("missing File conversion");
    if (!entries) throw new Error("missing directory steps");
    if (selected.len() !== 3) throw new Error("missing target trait");
    return error;
}

function checkConversion(item: Item, input: string, output: string): void {
    const types: string[] = ["string"];
    const matchRow = closeLink(item.link, types);
    const link: borrow<Link | null> = matchRow.link;
    if (link === null) { throw new Error(matchRow.error); }
    if (link.conversions[0] !== input || link.conversions[1] !== output) { throw new Error(item.name); }
}

function checkGeneric(lib: Library, item: Item): void {
    let none: string[] = [];
    if (closeLink(item.link, none).error.isEmpty()) { throw new Error("missing T"); }
    for (const type of ["int32", "string"]) {
        const conversion = "direct";
        const input = type === "string" ? "owned<string>" : "int32";
        const types: string[] = [type];
        const matched = closeLink(item.link, types);
        const closed: borrow<Link | null> = matched.link;
        if (closed === null) { throw new Error(matched.error); }
        if (closed.arguments[0] !== type || closed.result !== type || closed.inputs[0] !== input ||
            closed.conversions[0] !== conversion || closed.conversions[1] !== conversion ||
            closed.bounds.len() !== 1 || closed.bounds[0] !== type + ":core::clone::Clone") { throw new Error("closed " + type); }
    }
    if (item.link.result !== "T" || item.link.arguments.len() !== 0) { throw new Error("changed template"); }
}

function checkDeclarations(declarations: Set<string>): void {
    for (const text of [
        "export declare function take<T extends Clone>(x: owned<T>): T;",
        "export declare function width(x: Slice<uint8>): uint64;",
        "export declare function copied(x: int32): int32;",
        "export declare function missing(): void;",
        "export declare function Measure_(width: int32): Measure;",
        "export const BIT: int16 = 64;",
        "export const MAXIMUM: uint64 = 18446744073709551615;",
        "export declare function wrong(_x: Slice<int32>): void;",
        "export declare function wrong(_x: Pointer<int32>): void;",
        "export declare function wrong(_x: Pointer<int32> | null): void;",
        "export declare function twice(value: int32): int32;",
        "export declare function double(value: int32): int32;",
        "export declare function both(x: Pair, y: Pair): origins<Both, x | y>;",
        "export declare function interval(): { start: uint64; end: uint64 };",
        "export declare function count(): uint64;",
        "export declare function text(x: string): string;",
        "export declare function view_words(words: Slice<string>): uint64;",
        "export declare function edit_words(words: mut<Slice<string>>): void;",
        "export declare function edit_word(word: mut<string>): void;",
        "export declare function read_word(word: string): string;",
        "export declare function view_word(word: string): borrow<string, word>;",
        "export declare function maybe_word(word: string): borrow<string | null, word>;",
        "export declare function static_word(): string;",
        "export declare function echo_words<T>(words: Slice<T>): uint64;",
        "export declare function replace_word<T>(word: mut<T>, next: owned<T>): void;",
        "export declare function examine(items: Slice<View>): uint64;",
        "export declare function exchange(items: mut<Slice<View>>): void;",
        "export declare function offsets(i: uint64): { first: uint64; second: int64 } | null;",
        "export declare function sized<T>(x: T): borrow<T, x>;",
        "export declare function maybe(x: Pair): borrow<Pair | null, x>;",
        "export declare function maybe_view(x: Pair): origins<View | null, x>;",
        "export declare function same(x: Pair): borrow<Pair, x>;",
        "export declare function read(p: string): string;",
        "export declare function bits(a: mut<Slice<uint8>>, b: uint64): uint8 | null;",
        "export declare function iter(): Sequence<int32>;",
        "export declare function values(items: Slice<int32>): Sequence<int32>;",
        "export declare function types<T>(items: Slice<T>): Sequence<int32>;",
        "export declare function independent(items: Slice<int32>): Sequence<int32>;",
        "export declare function as_view(x: Pair): origins<View, x>;",
        "sequence(this: owned<Counter>): Sequence<int32>;",
        "next(this: mut<Counter>): int32 | null;",
        "export declare class Held<T>",
        "export declare function later(): Task<int32>;",
        "export type Alias = Pair;",
        "export const SIZE: int32 = 4;",
        "export type Value = Value_Empty | Value_Count | Value_Point;"
    ]) {
        if (!declarations.contains(text)) { throw new Error(text); }
    }
}

function checkClass(reader: Reader, item: Item): void {
    const row = reader.find(item.id);
    if (row === null) throw new Error("no class link");
    let copy = false;
    let clone = false;
    for (const trait of row.traits) {
        if (trait === "core::marker::Copy") copy = true;
        if (trait === "core::clone::Clone") clone = true;
    }
    if (!copy || !clone) throw new Error("missing native traits");
    if (!item.text.contains("Copy, Plain")) throw new Error("missing complete native record evidence " + item.text);
    if (row.fields.len() !== 1 || row.fields[0].source !== "type" || row.fields[0].native !== "type") {
        throw new Error("lost raw field spelling");
    }
}

function checkNativeCallback(reader: mut<Reader>): void {
    const builders: string[] = ["Builder"];
    const thread = reader.select(".", "std::thread", builders);
    if (!thread.error.isEmpty()) throw new Error(thread.error);
    let spawn = new Set<string>();
    for (const item of thread.items) {
        if (item.name !== "spawn" || item.link.conversions[1] !== "once(direct)") continue;
        const types: string[] = ["string"];
        const closed = closeLink(item.link, types);
        const link: borrow<Link | null> = closed.link;
        if (link === null) throw new Error(closed.error);
        if (!link.inputs[1].contains("() => string") || !link.result.contains("string") ||
            link.conversions[1] !== "once(direct)") throw new Error(item.text);
        for (const fact of item.facts) if (fact.subject === "input") spawn.insert(fact.name + "=" + fact.value);
    }
    if (!spawn.contains("accepts=native") || !spawn.contains("keeps=yes") || !spawn.contains("calls=foreign") ||
        !spawn.contains("calls=later") || spawn.contains("calls=repeated") || spawn.contains("calls=overlapping")) throw new Error("thread transfer");
    const owners: string[] = ["Command"];
    const library = reader.select(".", "std::process", owners);
    if (!library.error.isEmpty()) throw new Error(library.error);
    for (const item of library.items) if (item.name === "pre_exec") throw new Error(item.text);
    for (const omission of library.omissions) {
        if (omission.name !== "pre_exec") continue;
        if (!omission.reason.contains("callback must return Result")) throw new Error(omission.reason);
        return;
    }
    throw new Error("missing incompatible callback diagnostic");
}

function checkOwner(reader: Reader, item: Item): void {
    const owner = reader.find(item.owner);
    if (owner === null) throw new Error("missing declaring type");
    const none: string[] = [];
    const first: string[] = ["string", "uint32"];
    const second: string[] = ["uint32", "string"];
    const one = closeMember(item.link, none, owner, first);
    const two = closeMember(item.link, none, owner, second);
    const a: borrow<Link | null> = one.link;
    const b: borrow<Link | null> = two.link;
    if (a === null || b === null) throw new Error(one.error + two.error);
    if (a.conversions[1] !== "direct" || a.conversions[3] !== "direct") throw new Error(a.conversions.join(" "));
    if (b.conversions[2] !== "direct" || b.conversions[3] !== "direct") throw new Error(b.conversions.join(" "));
    if (item.link.parameters.len() !== 0 || closeMember(item.link, none, owner, none).error.isEmpty()) {
        throw new Error("member arity");
    }
}

// A value of any case has the lifetime of its enum, so every class of a case holds the loan.
function checkCases(reader: mut<Reader>): void {
    const names: string[] = ["Component"];
    const lib = reader.select(".", "std::path", names);
    let cases = 0;
    let loans = 0;
    for (const item of lib.items) {
        if (item.type && item.name.startsWith("Component_")) cases += 1;
        if (item.name === "_loan_0" && item.owner.contains("::Component::")) loans += 1;
    }
    if (cases !== 5 || loans !== 5) throw new Error("missing loan of a case");
}

function checkCarried(reader: mut<Reader>): void {
    const owners: string[] = ["HashMap"];
    const lib = reader.select(".", "std::collections", owners);
    if (!lib.error.isEmpty()) throw new Error(lib.error);
    for (const item of lib.items) {
        if (item.name !== "insert" || !item.owner.endsWith("::HashMap")) continue;
        if (item.link.result !== "origins<V | null, this | v>" || !item.text.endsWith(item.link.result + ";")) {
            throw new Error(item.text);
        }
        checkOwner(reader, item);
        let sources: string[] = [];
        for (const fact of item.facts) {
            if (fact.name !== "escapes" || fact.value !== "result") continue;
            sources.push(fact.subject === "receiver" ? "this" : item.link.names[fact.position + 1]);
        }
        if (sources.join(" | ") !== "this | v") throw new Error("wrong generic origins");
        return;
    }
    throw new Error("missing insertion");
}

function checkPrimitives(reader: mut<Reader>): void {
    const types: string[] = ["f32", "f64"];
    const lib = reader.select(".", "std::primitive", types);
    if (!lib.error.isEmpty()) throw new Error(lib.error);
    let signatures = new Set<string>();
    for (const item of lib.items) {
        if (item.name !== "sqrt" && item.name !== "atan2") continue;
        if (item.link.receiver || !item.text.startsWith("static ")) throw new Error("primitive receiver");
        const width = item.owner.endsWith("::f32") ? "float32" : "float64";
        if (item.link.result !== width || item.link.inputs[0] !== width) throw new Error(item.text);
        if (item.name === "atan2" && item.link.inputs[1] !== width) throw new Error("binary scalar");
        signatures.insert(item.link.path);
    }
    if (signatures.len() !== 4 || !signatures.contains("std::primitive::f64::sqrt")) throw new Error("primitive methods");
}

function checkConversions(reader: mut<Reader>): void {
    const names: string[] = ["Ipv4Addr", "Ipv6Addr"];
    const net = reader.select(".", "core::net", names);
    if (!net.error.isEmpty()) throw new Error(net.error);
    let count = 0;
    let octets = false;
    let wide = false;
    for (const item of net.items) {
        if (item.name === "to_string" && item.owner.endsWith("::Ipv4Addr")) {
            if (item.link.conversions.join(",") !== "&,direct" || !item.link.receiver ||
                !item.link.path.endsWith(" as std::string::ToString>::to_string")) throw new Error("Display");
            count += 1;
        }
        if (item.name === "from" && item.owner.endsWith("::Ipv6Addr") && item.link.inputs[0] === "uint8[16]" && item.link.conversions[0] === "copy") octets = true;
        if (item.name === "from" && item.owner.endsWith("::Ipv6Addr") && item.link.inputs[0] === "uint128") wide = true;
    }
    if (count !== 1 || !octets || !wide) throw new Error("missing address conversions");
}

function checkMarkers(reader: mut<Reader>): void {
    checkConversions(reader);
    checkPrimitives(reader);
    checkCarried(reader);
    checkCases(reader);
    checkNativeCallback(reader);
    const attributes: string[] = ["cold", "must_use"];
    const core = reader.select(".", "core", attributes);
    if (!core.error.isEmpty()) { throw new Error(core.error); }
    let names = new Set<string>();
    for (const entry of core.items) {
        names.insert(entry.name);
        const marker = reader.marker(entry.id);
        if (marker === null || marker.path !== entry.name) { throw new Error("attribute identity"); }
    }
    for (const name of attributes) {
        if (!names.contains(name)) { throw new Error("missing core attribute " + name); }
    }
    if (core.items.len() !== attributes.len()) { throw new Error("unexpected core attributes"); }
    const derived: string[] = ["Debug"];
    const format = reader.select(".", "core::fmt", derived);
    if (!format.error.isEmpty()) { throw new Error(format.error); }
    if (format.items.len() !== 1) { throw new Error("derive export"); }
    const debug = reader.marker(format.items[0].id);
    if (debug === null || !debug.derive || debug.path !== "core::fmt::Debug") { throw new Error("derive path"); }
    if (compareStandard(reader) !== "io") { throw new Error("standard file result"); }
}

export function main(): void {
    packageNames();
    let reader = new Reader(new Inspections());
    const lib = reader.read(".", "calc");
    if (!lib.error.isEmpty()) { throw new Error(lib.error); }
    const fileCount = reader.files.len();
    const requested: string[] = ["pick"];
    const child = reader.select(".", "calc::child", requested);
    if (fileCount === 0 || reader.files.len() !== fileCount) throw new Error("repeated crate inputs");
    if (child.references.len() !== 1 || (child.references[0].module ?? "") !== "calc" || child.references[0].name !== "Pair") {
        throw new Error("cross-module type");
    }
    if (lib.references.len() !== 1 || !lib.references[0].exported || lib.references[0].name !== "Also" || lib.references[0].id !== child.references[0].id) {
        throw new Error("type alias changed identity");
    }
    let declarations = new Set<string>();
    let omitted = new Set<string>();
    for (const item of lib.items) {
        declarations.insert(item.text);
        if (item.name === "read" && item.link.error !== "io") { throw new Error("io error"); }
        let facts = new Set<string>();
        for (const fact of item.facts) facts.insert(fact.name + "=" + fact.value);
        if (item.name === "missing" || item.name === "checked" || item.name === "wrong")
            if (item.link.unsafe !== (item.name !== "wrong") || !facts.contains(item.name === "missing" ? "requires=required" : "requires=text") || !facts.contains("thread=any")) throw new Error("unsafe obligation of " + item.name);
        if (item.name === "wrong") {
            if (!facts.contains("escapes=no")) throw new Error("raw premise");
            const optional = item.link.inputs[0].endsWith(" | null");
            const expected = optional ? "raw-constant" : item.pointer ? "raw-const" : "raw-read";
            if (item.link.conversions[0] !== expected || facts.contains("writes=replace")) throw new Error("raw read");
            if (item.pointer && !item.id.endsWith(optional ? "#nullable.0" : "#address.0")) throw new Error("address overload identity");
        }
        if (item.name === "numbers") {
            if (item.link.inputs[0] !== "int32[3]" || item.link.conversions[0] !== "copy") throw new Error("plain fixed input");
            for (const fact of item.facts) if (fact.name === "keeps") throw new Error("array ownership");
        }
        if (item.name === "Named") checkClass(reader, item);
        if (item.name === "take") { checkGeneric(lib, item); }
        if (item.name === "echo_words") { checkConversion(item, "&", "usize"); }
        if (item.name === "view_words" && item.link.conversions.join(",") !== "&,usize") throw new Error(item.text);
        if (item.name === "edit_words" || item.name === "edit_word") {
            if (item.link.conversions[0] !== "&mut") throw new Error(item.text);
        }
        if (item.name === "view_word" && item.link.conversions.join(",") !== "str,borrow") throw new Error(item.text);
        if (item.name === "maybe_word" && item.link.conversions.join(",") !== "str,option(borrow)") throw new Error(item.text);
        if (item.name === "static_word" && item.link.conversions.join(",") !== "copy-str") throw new Error(item.text);
        if (item.name === "read_word" && item.link.conversions.join(",") !== "&,copy-string") throw new Error(item.text);
        if (item.name === "direct" && item.link.conversions.join(",") !== "direct,direct") throw new Error(item.text);
        if (item.name === "replace_word") {
            const matchRow = closeLink(item.link, ["string"]);
            const closed: borrow<Link | null> = matchRow.link;
            if (closed === null || closed.conversions.join(",") !== "&mut,direct,direct") throw new Error(item.text);
        }
        if (item.name === "length") { checkConversion(item, "&", "usize"); }
        if (item.name === "wrap") { checkConversion(item, "direct", "direct"); }
        if (item.name === "stack") { checkConversion(item, "direct", "direct"); }
        if (item.name === "Measure_" && item.link.path !== "calc::Measure") throw new Error("value namespace link");
        if (item.name === "twice") {
            const link = reader.find(item.id);
            if (link === null || link.path !== "calc::twice" || link.conversions.len() !== 2) { throw new Error("link"); }
        }
    }
    let constructorSeen = false;
    let carried = 0;
    for (const item of lib.items) {
        if (!item.owner.endsWith("::Token")) continue;
        if (item.name === "new") {
            if (!item.constructs) throw new Error(item.text);
            for (const fact of item.facts) {
                if (fact.name === "escapes" && fact.value === "result") throw new Error(item.text);
            }
            constructorSeen = true;
        }
        const expected = item.name === "snapshot" ? "origins<Token<T>, this>" :
            item.name === "swap" ? "origins<Token<T>, this | other>" :
            item.name === "independent" ? "origins<U, value>" : "";
        if (expected.isEmpty()) continue;
        if (item.link.result !== expected) throw new Error(item.text);
        for (const fact of item.facts) {
            if (fact.subject !== "receiver" || fact.name !== "escapes") continue;
            if (fact.value !== (item.name === "independent" ? "no" : "result")) throw new Error(item.text);
            carried += 1;
        }
    }
    if (!constructorSeen) throw new Error("missing generic constructor");
    if (carried !== 3) throw new Error("missing generic receiver contract");
    for (const row of lib.omissions) { omitted.insert(row.name); }
    if (!omitted.contains("view")) throw new Error("loan of copied receiver");
    for (const name of ["repeated", "keep", "nested", "tied", "refs", "fixed", "writable", "retained", "captures"]) {
        if (!omitted.contains(name)) { throw new Error(name); }
    }
    checkDeclarations(declarations);
    checkMarkers(reader);
}
`;

async function runReader(folder, program) {
    const sources = await commandSources();
    sources.set("backend/libraries/main.ts", { text: program, native: null });
    const settings = { main: "src/backend/libraries/main.ts", autoImport: compilerImports };
    const command = await bootstrap({ sources, output: realpathSync(folder), settings });
    execFileSync(process.execPath, [command], { cwd: folder });
}
test("the reader publishes forms, omissions, origins and native link checks", () => runReader(fixture(), client));
test("application loans and jobs use resolved runtime types", () => runReader(boundedFixture(), boundedClient));

test("one Cargo command covers the missing features of the reached modules", () => {
    const folder = fixture();
    const manifest = join(folder, "math/Cargo.toml");
    writeFileSync(manifest, readFileSync(manifest, "utf8") + "network=[]\nunused=[]\n");
    writeFileSync(
        join(folder, "math/src/lib.rs"),
        source +
            `
#[cfg(feature = "network")] #[path = "net.rs"] pub mod net;
#[cfg(feature = "unused")] #[path = "unused.rs"] pub mod unused;
`,
    );
    const [reason, site] = feature(folder, "calc", ["child", "net", "extra", "net"]);
    assert.equal(site, "net");
    assert.equal(
        reason,
        "Missing features extra, network of reader-math. Run cargo add --path math --rename calc --features extra,network",
    );
});

test("a linked project keeps the same Cargo identity and repair paths", () => {
    const folder = fixture();
    const link = join(temporaryDirectory("linked project "), "app");
    symlinkSync(folder, link, "dir");
    const direct = request(folder, "calc", folder, []);
    assert.equal(direct[0], "");
    assert.deepEqual(request(link, "calc", link, []), direct);
    assert.deepEqual(dependency(link, join(folder, "math")), ["", "calc"]);
    assert.equal(
        feature(link, "calc", "extra")[0],
        "Missing feature extra of reader-math. Run cargo add --path math --rename calc --features extra",
    );
    mkdirSync(join(folder, "other"));
    writeFileSync(join(folder, "other/Cargo.toml"), '[package]\nname="other"\nversion="1.0.0"\n');
    assert.deepEqual(dependency(link, join(folder, "other")), [
        "Add a distinct direct dependency using cargo add --path 'other'",
    ]);
});

test("standard imports require matching sources and target libraries", () => {
    const folder = temporaryDirectory("rust toolchains ");
    const bare = join(folder, "bare");
    const installed = join(folder, "toolchains/stable-test-host");
    const bin = join(bare, "bin");
    const tool = new URL("../../reader/tool.mjs", import.meta.url).href;
    const env = {
        ...process.env,
        PATH: bin + ":" + process.env.PATH,
        RUSTUP_HOME: folder,
        RUSTC: join(bin, "rustc"),
        CARGO_BUILD_TARGET: "test-host",
    };
    const read = () =>
        JSON.parse(
            execFileSync(
                process.execPath,
                [
                    "--input-type=module",
                    "-e",
                    "import { documentation } from " +
                        JSON.stringify(tool) +
                        ';console.log(JSON.stringify(documentation(".", "core", ".", [])));',
                ],
                { cwd: folder, env, encoding: "utf8" },
            ),
        );
    const version = '#!/bin/sh\nif [ "$1" = -vV ]; then echo "release: 1.98.1"; echo "host: test-host"; exit 0; fi\n';
    mkdirSync(bin, { recursive: true });
    writeFileSync(env.RUSTC, version + 'echo "$PWD/bare"\n', { mode: 0o755 });
    writeFileSync(join(bin, "rustdoc"), version + "exit 1\n", { mode: 0o755 });
    const [error] = read();
    assert.match(error, /Reading core needs matching rust-src.*rustup component add rust-src/);
    assert.doesNotMatch(error, /cargo fetch/);
    const source = join(installed, "lib/rustlib/src/rust/library/core/src");
    mkdirSync(source, { recursive: true });

    mkdirSync(join(installed, "bin"));
    writeFileSync(join(source, "lib.rs"), "");
    symlinkSync(env.RUSTC, join(installed, "bin/rustc"));
    writeFileSync(
        join(installed, "bin/rustdoc"),
        version + 'while [ "$1" != -o ]; do shift; done\necho "{}" > "$2/core.json"\n',
        {
            mode: 0o755,
        },
    );
    assert.match(read()[0], /Missing Rust target libraries/);
    mkdirSync(join(installed, "lib/rustlib/test-host/lib"), { recursive: true });
    assert.equal(read()[0], "");
    const standalone = join(folder, "standalone");
    mkdirSync(standalone);
    for (const item of ["bin", "lib"]) {
        symlinkSync(join(installed, item), join(standalone, item), "dir");
    }
    env.RUSTUP_HOME = join(folder, "empty");
    writeFileSync(env.RUSTC, version + 'echo "$PWD/standalone"\n');
    assert.equal(read()[0], "");
});
