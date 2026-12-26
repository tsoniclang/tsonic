import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { symlink } from "node:fs/promises";
import { commandPackage } from "../../scripts/command-package.mjs";
import { application, documentation, manifest, roots, version } from "../../libraries/tool.mjs";

test("the command package finds its native files through linked script and output folders", async () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-command-"));
    const scripts = join(folder, "scripts"), parent = join(folder, "deep", "inside"), link = join(folder, "link");
    await symlink(fileURLToPath(new URL("../../scripts", import.meta.url)), scripts, "dir");
    mkdirSync(parent, { recursive: true });
    await symlink(parent, link, "dir");
    execFileSync(process.execPath, [join(scripts, "command-package.mjs"), join(link, "package")], { timeout: 60_000 });
    const bytes = await import(join(parent, "package/src/backend/libraries/bytes.mjs"));
    assert.equal(bytes.input, (await import("../../libraries/bytes.mjs")).input);
});

function fields(toml) {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-manifest-"));
    writeFileSync(join(folder, "Cargo.toml"), toml);
    return manifest(folder);
}

test("the runtime is the crate in the installed backend", () => {
    const head = '[package]\nedition = "2024"\nrust-version = "1.98.1"\n[dependencies]\n';
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-path-"));
    const runtime = "node_modules/@tsonic/rust/runtime";
    mkdirSync(join(folder, runtime), { recursive: true });
    writeFileSync(join(folder, runtime, "Cargo.toml"), `[package]\nname = "tsonic_runtime"\nversion = "${version()}"`);
    const path = `tsonic_runtime = { path = "./${runtime}" }`;
    writeFileSync(join(folder, "Cargo.toml"), head + path);
    assert.deepEqual(manifest(folder), ["", "2024", "1.98.1", "tsonic_runtime", version()]);
    writeFileSync(join(folder, "Cargo.toml"), head + path.replace("{", '{ package = "other",'));
    assert.equal(manifest(folder)[3], "");
    assert.equal(fields(head + 'tsonic_runtime = "1"')[3], "");
    assert.notEqual(fields(head + "tsonic_runtime = {")[0], "");
});

test("Cargo roots distinguish every binary from the library and ignore panic profiles", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-roots-"));
    writeFileSync(join(folder, "Cargo.toml"), `
[package]
name = "tool"
[lib]
path = "dist/lib.rs"
[[bin]]
name = "other"
path = "src/other.rs"
[[bin]]
name = "tool"
path = "dist/main.rs"
[profile.dev]
panic = "abort"`);
    assert.deepEqual(roots(folder), ["", "tool", "dist/lib.rs", "src/other.rs", "dist/main.rs"]);
});

function project(folder) {
    function write(path, text) {
        const file = join(folder, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
    }
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    write("Cargo.toml", `[package]
name="app"
version="0.1.0"
edition="2024"
[[bin]]
name="app"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
calc={path="math",package="reader-math"}
`);
    write("Cargo.lock", `version=4
[[package]]
name="app"
version="0.1.0"
dependencies=["reader-math","tsonic_runtime"]
[[package]]
name="reader-math"
version="1.2.3"
[[package]]
name="tsonic_runtime"
version="${version()}"
`);
    write("node_modules/@tsonic/rust/runtime/Cargo.toml", `[package]
name="tsonic_runtime"
edition="2024"
version="${version()}"`);
    write("node_modules/@tsonic/rust/runtime/src/lib.rs", "");
    write("math/Cargo.toml", '[package]\nname="reader-math"\nversion="1.2.3"\nedition="2024"');
    write("math/src/lib.rs", "pub fn twice(n:i32)->i32 {n*2} pub fn take<T: Clone>(value:T)->T { value } pub mod more {pub fn inc(n:i32)->i32 {n+1}}");
    nativeFiles(write);
    write("src/main.ts", `import { render } from "./render";
import { shared } from "./shared";
import { make } from "./make";
import { unused } from "./unused";
import { twice, take } from "calc";
import { inc } from "calc::more";
export function main(): void {
    const message = take<string>("ready");
    const result = render(shared(twice(inc(take<int32>(make(8).left)))));
}
`);
    return write;
}

let staged;
async function executable() {
    if (process.env.TSONIC_RUST_COMMAND) return process.env.TSONIC_RUST_COMMAND;
    if (staged) return staged;
    const command = mkdtempSync(join(tmpdir(), "rust command "));
    await commandPackage(command);
    const js = join(dirname(fileURLToPath(import.meta.resolve("@tsonic/javascript"))), "start.mjs");
    execFileSync(process.execPath, [js, "build"], { cwd: command });
    staged = join(command, "out/js/start.mjs");
    return staged;
}

test("reached siblings share a probe, repeated package modules have one manifest row", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rust native "));
    const cli = await executable();
    const app = join(dir, "app");
    const write = project(app);
    const run = mode => spawnSync(process.execPath, [cli, mode], { cwd: app, encoding: "utf8" });
    const build = run("build");
    assert.equal(build.status, 0, build.stderr);
    const root = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    assert.match(root, /#\[path = "\.\.\/\.\.\/src\/render\.rs"\] (?:pub )?mod app_render_native;/);
    assert.match(root, /crate::app_render_native::render\(/);
    assert.match(root, /mod app_shared_native;/);
    assert.match(root, /mod app_data_native;/);
    assert.match(readFileSync(join(app, "out/rust/tsonic_types.rs"), "utf8"), /crate::app_data_native::Pair/);
    assert.match(root, /calc::take::<i32>\(/);
    assert.match(root, /calc::take::<String>\(/);
    assert.doesNotMatch(root, /\bapp_unused_native\b|src\/unused\.rs|\bunused\b/);
    const { packages } = JSON.parse(readFileSync(join(app, "out/rust/manifest.json"), "utf8"));
    assert.equal(packages.length, 1);
    assert.equal(packages[0].name, "reader-math");
    assert.equal(packages[0].version, "1.2.3");
    assert.match(packages[0].checksum, /^[0-9a-f]{64}$/);
    write("src/render.rs", "pub fn render(n:i32)->i64 {n as i64}");
    const check = run("check");
    assert.equal(check.status, 1, check.stderr);
    assert.match(check.stderr, /render\.ts:.*RUST_LINK.*result/);
    assert.equal(readFileSync(join(app, "out/rust/main.rs"), "utf8"), root);
});

test("an installed package accepts a detached future but refuses one capturing its argument", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rust installed "));
    const cli = await executable();
    const app = join(dir, "app");
    const write = project(app);
    write("package.json", JSON.stringify({ dependencies: { provider: "*" } }));
    const root = "node_modules/provider/";
    write(root + "package.json", JSON.stringify({ name: "provider", version: "1.2.3" }));
    write(root + "tsonic.json", JSON.stringify({ name: "test:", targets: ["rust"] }));
    write(root + "Cargo.toml", '[package]\nname="reader-math"\nversion="1.2.3"\nedition="2024"\n[lib]\npath="src/native.rs"');
    write("Cargo.toml", readFileSync(join(app, "Cargo.toml"), "utf8").replace('path="math"', 'path="node_modules/provider"'));
    write(root + "src/native.rs", "pub mod left; pub mod right;");
    for (const name of ["left", "right"]) {
        write(root + "src/" + name + ".ts", "export declare function " + name + "(text: string): Task<void>;");
        const facts = { fails: false, thread: "program", requires: "nothing", reenters: false, inputs: [{}] };
        write(root + "src/" + name + ".rules.json", JSON.stringify({ [name]: facts }));
        write(root + "src/" + name + ".rs", "pub fn " + name +
            "(text: &str) -> impl std::future::Future<Output=std::io::Result<()>> + use<> { std::future::ready(Ok(())) }");
    }
    write("src/main.ts", `import { left } from "test:left";
import { right } from "test:right";
export async function main(): Task<void> { await left("one"); await right("two"); }`);
    const build = () => spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    const accepted = build();
    assert.equal(accepted.status, 0, accepted.stderr);
    const text = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    for (const side of ["left", "right"]) assert.ok(text.includes("calc::" + side + "::" + side + "("));
    // Immediate failure and completion failure must be checked on opposite sides of task creation.
    write(root + "src/right.rs", "pub fn right(_: &str) -> std::io::Result<impl std::future::Future<Output=std::io::Result<()>> + use<>> { Ok(std::future::ready(Ok(()))) }");
    const missing = build();
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /undeclared failure/);
    write(root + "src/right.rules.json", JSON.stringify({ right: { fails: true, thread: "program", requires: "nothing", reenters: false, inputs: [{}] } }));
    const both = build();
    assert.equal(both.status, 0, both.stderr);
    const emitted = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    assert.match(emitted, /calc::right::right\([^;]+map_err[^;]+\?;[^;]+native_future[^;]+await\?\.map_err/);
    write(root + "src/left.rs", "pub fn left(text: &str) -> impl std::future::Future<Output=()> + '_ { async move { let _ = text.len(); } }");
    const refused = build();
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /RUST_LINK/);
});

function nativeFiles(write) {
    const facts = { fails: false, thread: "any", requires: "nothing", reenters: false, inputs: [{}] };
    for (const name of ["render", "shared", "unused"]) {
        write("src/" + name + ".ts", `export declare function ${name}(n: int32): int32;`);
        write("src/" + name + ".rules.json", JSON.stringify({ [name]: facts }));
    }
    write("src/data.ts", "export declare class Pair implements ImplicitlyCopyable { left: int32; }");
    write("src/data.rules.json", JSON.stringify({ Pair: { category: "value" } }));
    write("src/data.rs", "#[derive(Clone, Copy)] pub struct Pair { pub left: i32 }");
    write("src/make.ts", 'import { Pair } from "./data"; export declare function make(n: int32): Pair;');
    write("src/make.rules.json", JSON.stringify({ make: facts }));
    write("src/make.rs", "use crate::app_data_native::Pair; pub fn make(n:i32)->Pair { Pair { left:n } }");
    write("src/render.rs", "pub fn render(n:i32)->i32 {crate::app_shared_native::shared(n)}");
    write("src/shared.rs", "pub fn shared(n:i32)->i32 {n/2}");
}

test("a macro implementation discharges the bound only for its closed scalar", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust trait "));
    const write = project(app);
    write("src/lane.ts", "export declare function width<T extends int32 | int64>(): uint32;");
    const width = { types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    write("src/lane.rules.json", JSON.stringify({ width }));
    write("src/lane.rs", `
        pub trait Width {}
        macro_rules! accept { ($ty:ty) => { impl Width for $ty {} }; }
        accept!(i32);
        pub fn width<T: Width>() -> u32 { std::mem::size_of::<T>() as u32 }
    `);
    const cli = await executable();
    function build(type) {
        write("src/main.ts", 'import { width } from "./lane"; export function main(): void { const n = width<' + type + '>(); }');
        return spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    }
    const accepted = build("int32");
    assert.equal(accepted.status, 0, accepted.stderr);
    const missing = build("int64");
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /RUST_LINK.*requires .*Width/);
});

test("a native closure can borrow a function during the call", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust callback "));
    const write = project(app);
    write("node_modules/@tsonic/rust/runtime/src/lib.rs", "pub struct Failure; pub struct Text;");
    write("src/run.ts", "export declare function run(visit: (word: string) => void): void;");
    const input = { escapes: "no", calls: ["during", "repeated"], accepts: "passes" };
    write("src/run.rules.json", JSON.stringify({ run: { thread: "program", requires: "nothing", inputs: [input] } }));
    write("src/run.rs", `use tsonic_runtime::{Text, Failure};
/// tsonic:loop
pub fn run(mut visit: impl FnMut(Text) -> Result<(), Failure>) -> Result<(), Failure> { visit(Text) }`);
    write("src/main.ts", 'import { run } from "./run"; export function main(): void { run((word: string): void => {}); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const code = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    assert.match(code, /::run\(\{ let /);
    assert.doesNotMatch(code, /Held::new/);
});

test("static methods with the same name retain distinct owners without instances", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust static "));
    const write = project(app);
    const facts = { fails: false, reenters: false, thread: "program", requires: "nothing", inputs: [] };
    const rules = {};
    const names = ["First", "Second"];
    for (const name of names) {
        rules[name] = { category: "owner", release: "platform" };
        rules[name + ".constructor"] = facts;
        rules[name + ".read"] = facts;
    }
    write("src/values.ts", names.map(n => `export declare class ${n} { private constructor(); static read(): int32; }`).join("\n"));
    write("src/values.rules.json", JSON.stringify(rules));
    write("src/values.rs", names.map((n, i) => `pub struct ${n}; impl ${n} { pub fn read() -> i32 { ${i} } }`).join("\n"));
    write("src/main.ts", 'import { First, Second } from "./values"; export function main(): void { if (First.read() === Second.read()) throw new Error("owner"); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const code = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    for (const name of names) assert.ok(code.includes("::" + name + "::read()"));
});

test("an unreachable first overload keeps its source position", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust overload "));
    const write = project(app);
    const facts = { thread: "any", requires: "nothing" };
    write("src/tag.ts", "export declare function tag(v: string): string;\nexport declare function tag(v: int32): string;");
    write("src/tag.rs", 'pub fn tag(_: &str) -> String { String::new() } pub fn tag_1(n:i32) -> String { n.to_string() }');
    write("src/tag.rules.json", JSON.stringify({ "tag(string)": facts, "tag(int32)": facts }));
    write("src/main.ts", 'import { tag } from "./tag"; export function main(): void { if (tag(7) !== "7") throw new Error("tag"); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /::tag_1\(/);
});

test("native Send and Sync need the corresponding closed language proof", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust proofs "));
    const write = project(app);
    const facts = { types: [{ takes: "any" }], thread: "any", requires: "nothing", inputs: [] };
    write("src/lane.rules.json", JSON.stringify({ width: facts }));
    write("src/lane.rs", "pub fn width<T: Send + Sync>() -> u32 { std::mem::size_of::<T>() as u32 }");
    const cli = await executable();
    function build(bound, type) {
        write("src/lane.ts", "export declare function width<T extends " + bound + ">(): uint32;");
        write("src/main.ts", 'import { width } from "./lane"; class Cell { value: int32; constructor() { this.value = 0; } } export function main(): void { const n = width<' + type + '>(); }');
        return spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    }
    const good = build("Sendable & Shareable", "Cell");
    assert.equal(good.status, 0, good.stderr);
    for (const [bound, missing] of [["Sendable", "Sync"], ["Shareable", "Send"]]) {
        const result = build(bound, "int32");
        assert.equal(result.status, 1, result.stderr);
        assert.match(result.stderr, new RegExp("RUST_LINK.*requires .*" + missing));
    }
});

test("the adapter lends a temporary option containing a copied native handle", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust option "));
    const write = project(app);
    const facts = { fails: false, reenters: false, thread: "program", requires: "nothing", inputs: [] };
    write("src/port.ts", `export declare class Port implements ImplicitlyCopyable { private constructor(); }
export declare function make(): Port;
export declare function send(port: Port | null): boolean;`);
    write("src/port.rules.json", JSON.stringify({
        Port: { category: "handle", identity: true, sendable: false, shareable: false },
        "Port.constructor": facts, make: facts, send: { ...facts, inputs: [{ escapes: "no" }] },
    }));
    write("src/port.rs", `#[derive(Clone, PartialEq)] pub struct Port;
pub fn make() -> Port { Port }
pub fn send(port: &Option<Port>) -> bool { port.is_some() }`);
    write("src/main.ts", `import { make, send } from "./port";
export function main(): void {
    const item = make();
    if (!send(item) || send(null) || !send(item)) throw new Error("port");
}`);
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /Clone::clone\(item.as_ref\(\)\)/);
});

test("owned nullable scalars use Rust Option by value", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust scalar option "));
    const write = project(app);
    write("src/set.ts", "export declare function set(flag: owned<boolean | null>, size: owned<uint32 | null>): void;");
    write("src/set.rules.json", JSON.stringify({ set: { thread: "any", requires: "nothing", inputs: [{}, {}] } }));
    write("src/set.rs", "pub fn set(_flag: Option<bool>, _size: Option<u32>) {}");
    write("src/main.ts", 'import { set } from "./set"; export function main(): void { set(true, null); set(null, 3); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
});

test("native Text distinguishes a shared read from a consumed handle", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust owned text "));
    const write = project(app);
    write("node_modules/@tsonic/rust/runtime/src/lib.rs", "pub struct Text;");
    write("src/path.ts", "export declare function put(a: string, b: owned<string>): void;");
    write("src/path.rules.json", JSON.stringify({ put: { thread: "any", requires: "nothing", inputs: [{}, {}] } }));
    write("src/path.rs", "use tsonic_runtime::Text; pub fn put(_a: &Text, _b: Text) {}");
    write("src/main.ts", 'import { put } from "./path"; export function main(): void { put("old", "new"); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
});

test("fresh Rustdoc output shares Cargo intermediates only within the same graph", () => {
    const folder = mkdtempSync(join(tmpdir(), "rustdoc reuse "));
    const write = project(folder);
    write("math/build.rs", "fn main() {}");
    const build = join(folder, "target/tsonic/read/build");
    const inspect = () => {
        const result = documentation(folder, "calc");
        assert.equal(result[0], "");
        return result;
    };
    assert.ok(inspect().includes("twice"));
    const initial = readdirSync(build);
    assert.equal(initial.length, 1);
    assert.ok(inspect().includes("twice"));
    write("src/helper.rs", "pub fn direct(n: i32) -> i32 { calc::twice(n) }");
    const probe = application(folder, ["helper", "src/helper.rs"]);
    assert.equal(probe[0], "");
    assert.ok(probe.includes("direct"));
    assert.deepEqual(readdirSync(build), initial);
    write("math/src/lib.rs", "pub fn changed() {}");
    assert.ok(inspect().includes("changed"));
    assert.equal(readdirSync(build).length, 2);
});

test("a mismatched native field fails at the declaration before output", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust native field "));
    const cli = await executable();
    const write = project(app);
    write("src/data.rs", "#[derive(Clone, Copy)] pub struct Pair { pub left: i64 }");
    write("src/make.rs", "use crate::app_data_native::Pair; pub fn make(n:i32)->Pair { Pair { left:n.into() } }");
    for (const mode of ["check", "build"]) {
        const run = spawnSync(process.execPath, [cli, mode], { cwd: app, encoding: "utf8" });
        assert.notEqual(run.status, 0, run.stdout);
        assert.match(run.stderr, /data\.ts:.*RUST_LINK.*left.*int32.*int64/);
        assert.throws(() => readFileSync(join(app, "out/rust/main.rs")), { code: "ENOENT" });
    }
});

test("private containment needs no Rust field but a public readonly field does", async () => {
    const app = mkdtempSync(join(tmpdir(), "rust field visibility "));
    const cli = await executable();
    const write = project(app);
    write("src/data.ts", `export declare class Pair implements ImplicitlyCopyable {
        readonly left: int32;
        private holds: int32;
    }`);
    const check = () => spawnSync(process.execPath, [cli, "check"], { cwd: app, encoding: "utf8" });
    const valid = check();
    assert.equal(valid.status, 0, valid.stderr);
    write("src/data.rs", "#[derive(Clone, Copy)] pub struct Pair {}");
    write("src/make.rs", "use crate::app_data_native::Pair; pub fn make(_n:i32)->Pair { Pair {} }");
    const missing = check();
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /data\.ts:.*RUST_LINK.*lacks public field left/);
});

test("workspace fields and runtime paths resolve from the declaring root", () => {
    const root = mkdtempSync(join(tmpdir(), "rust-workspace-"));
    const folder = join(root, "members/app");
    const runtime = "members/app/node_modules/@tsonic/rust/runtime";
    mkdirSync(join(root, runtime), { recursive: true });
    writeFileSync(join(root, runtime, "Cargo.toml"), `[package]\nname="tsonic_runtime"\nversion="${version()}"`);
    const file = join(root, "Cargo.toml");
    const parent = `[workspace]
members=["members/app"]
[workspace.package]
edition="2024"
rust-version="1.98.1"
[workspace.dependencies]
tsonic_runtime={path="${runtime}"}`;
    writeFileSync(file, parent);
    const child = `[package]
edition.workspace=true
rust-version.workspace=true
[dependencies]
tsonic_runtime.workspace=true`;
    const local = join(folder, "Cargo.toml");
    writeFileSync(local, child);
    const expected = ["", "2024", "1.98.1", "tsonic_runtime", version(), realpathSync(file)];
    assert.deepEqual(manifest(folder), expected);
    writeFileSync(local, child.replace("[package]", '[package]\nworkspace="../.."'));
    assert.deepEqual(manifest(folder), expected);
    writeFileSync(local, child + "\ntsonic_runtime.optional=true");
    assert.equal(manifest(folder)[3], "");
    writeFileSync(file, parent.replace('edition="2024"', ""));
    assert.match(manifest(folder)[0], /workspace.package.edition/);
});

// Invoke both implementations whenever the native command has been staged.
async function commandsForInputs() {
    const commands = [[process.execPath, await executable()]];
    if (process.env.TSONIC_RUST_NATIVE) commands.push([process.env.TSONIC_RUST_NATIVE]);
    return commands;
}

function commandResult(command, cwd, action, status) {
    const [bin, ...args] = command;
    const run = spawnSync(bin, [...args, action], { cwd, encoding: "utf8" });
    assert.ifError(run.error);
    assert.equal(run.signal, null, run.stderr);
    const report = run.stdout + run.stderr;
    assert.equal(run.status, status, report);
    return report;
}

// Rust HLD version rules and command project contract. The parent owns the path.
test("workspace inheritance in a real application honors versions and the installed runtime", async () => {
    for (const command of await commandsForInputs()) {
        const root = mkdtempSync(join(tmpdir(), "rust inherited application "));
        const child = join(root, "members/app");
        const write = project(child);
        const file = join(root, "Cargo.toml");
        const runtime = "members/app/node_modules/@tsonic/rust/runtime";
        const parent = `[workspace]
members=["members/app"]
resolver="3"
[workspace.package]
edition="2024"
rust-version="1.98.1"
[workspace.dependencies]
tsonic_runtime={path="${runtime}"}
`;
        const member = `[package]
name="app"
version="0.1.0"
edition.workspace=true
rust-version.workspace=true
[[bin]]
name="app"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime.workspace=true
`;
        write("src/main.ts", "export function main(): void {}");
        write("Cargo.toml", member);
        writeFileSync(file, parent);
        commandResult(command, child, "check", 0);
        commandResult(command, child, "build", 0);
        const generated = join(child, "out/rust/main.rs");
        const good = readFileSync(generated, "utf8");
        write("Cargo.toml", member.replace("[package]", '[package]\nworkspace="../.."'));
        commandResult(command, child, "build", 0);
        for (const [wrong, expected] of [
            [parent.replace('edition="2024"', 'edition="2021"'), /edition.*2021/],
            [parent.replace("1.98.1", "1.97.1"), /rust-version.*1\.97\.1/],
            [parent.replace(runtime, "members/app/other"), /tsonic_runtime|installed runtime/],
        ]) {
            // The wrong path leads to a real crate with the same identity.
            write("other/Cargo.toml", readFileSync(join(root, runtime, "Cargo.toml"), "utf8"));
            write("other/src/lib.rs", "");
            writeFileSync(file, wrong);
            const report = commandResult(command, child, "build", 1);
            assert.match(report, /RUST_VERSION/);
            assert.match(report, expected);
            assert.equal(readFileSync(generated, "utf8"), good);
        }
    }
});

// Shared LLD 24 names. Native paths retain exact identifiers, including a pair
// that would collide if every non-ASCII character became an underscore.
test("two distinct Unicode Rust functions keep their names at the call site", async () => {
    for (const command of await commandsForInputs()) {
        const app = mkdtempSync(join(tmpdir(), "rust unicode provider "));
        const write = project(app);
        write("math/src/lib.rs", "pub fn café()->i32 { 17 } pub fn cafè()->i32 { 25 }");
        write("src/main.ts", 'import { café, cafè } from "calc";\n' +
            'export function main(): void { if (café() + cafè() !== 42) throw new Error("names"); }');
        commandResult(command, app, "build", 0);
        const output = readFileSync(join(app, "out/rust/main.rs"), "utf8");
        assert.match(output, /calc::café\(/u);
        assert.match(output, /calc::cafè\(/u);
    }
});

// Shared LLD 14 and Rust HLD RUST_LINK. Include both complete signatures,
// since a mismatched input and a mismatched result can mention the same types.
test("native link diagnostics distinguish the two complete rendered signatures", async () => {
    for (const command of await commandsForInputs()) {
        const app = mkdtempSync(join(tmpdir(), "rust link details "));
        const write = project(app);
        write("src/main.ts", 'import { render } from "./render";\n' +
            "export function main(): void { const value = render(2); }");
        write("src/render.rs", "pub fn render(n:i32)->i32 { n }");
        commandResult(command, app, "build", 0);
        const path = join(app, "out/rust/main.rs");
        const before = readFileSync(path, "utf8");
        for (const [native, where, actual] of [
            ["pub fn render(n:i32)->i64 { n as i64 }", /result/i, /\([^)]*\b(?:i32|int32)\b[^)]*\)\s*(?:->|:|=>)\s*(?:int64|i64)\b/],
            ["pub fn render(n:i64)->i32 { n as i32 }", /input|parameter/i, /\([^)]*\b(?:i64|int64)\b[^)]*\)\s*(?:->|:|=>)\s*(?:int32|i32)\b/],
        ]) {
            write("src/render.rs", native);
            const report = commandResult(command, app, "check", 1);
            assert.match(report, /render\.ts:.*RUST_LINK/);
            assert.match(report, where);
            assert.match(report, /\([^)]*\bint32\b[^)]*\)\s*(?:->|:|=>)\s*int32\b/);
            assert.match(report, actual);
            assert.equal(readFileSync(path, "utf8"), before);
        }
    }
});

test("tuple ordinals, nested absence, unit elements and failures in Rust imports", async () => {
    for (const command of await commandsForInputs()) {
        const app = mkdtempSync(join(tmpdir(), "rust tuples "));
        const write = project(app);
        const tuple = length => "(" + Array(length).fill("i32").join(",") + ")";
        write("math/src/lib.rs", `
pub fn take(v: ${tuple(12)}) -> i32 { v.11 }
pub fn make() -> ${tuple(12)} { (1,2,3,4,5,6,7,8,9,10,11,12) }
pub fn many() -> ${tuple(13)} { unreachable!() }
pub fn absent() -> Option<Option<i32>> { None }
pub fn units() -> Vec<()> { vec![] }
pub fn nested() -> Result<Result<i32,String>,String> { Ok(Ok(1)) }
`);
        write("src/main.ts", 'import { make, take } from "calc";\n' +
            'export function main(): void { const row = make(); const a = row.ninth; const b = take(row); }');
        commandResult(command, app, "build", 0);
        assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /\.11\b/);
        for (const [name, message] of [["many", /named Rust struct/], ["absent", /Some\(None\).*enum/],
            ["units", /length/], ["nested", /one Result/]]) {
            write("src/main.ts", `import { ${name} } from "calc";\nexport function main(): void { ${name}(); }`);
            const report = commandResult(command, app, "check", 1);
            assert.match(report, /main\.ts:.*LINK10/);
            assert.match(report, message);
        }
    }
});

test("private and public native C names are reserved before output", async () => {
    for (const command of await commandsForInputs()) {
        const app = mkdtempSync(join(tmpdir(), "rust symbols "));
        const write = project(app);
        write("src/render.rs", `
pub fn render(n:i32)->i32 { n }
#[unsafe(no_mangle)] pub extern "C" fn exposed() {}
#[doc(hidden)] #[unsafe(export_name="occupied")] fn private() {}
`);
        const main = name => `import { render } from "./render";
attr(cname("${name}")); export function twice(n: int32): int32 { return n + n; }
export function main(): void { const x = render(twice(1)); }`;
        write("src/main.ts", main("available"));
        commandResult(command, app, "build", 0);
        const file = join(app, "out/rust/main.rs");
        const before = readFileSync(file, "utf8");
        for (const name of ["exposed", "occupied"]) {
            write("src/main.ts", main(name));
            const report = commandResult(command, app, "build", 1);
            assert.match(report, new RegExp("main.ts:.*RUST_ATTRIBUTE.*" + name));
            assert.equal(readFileSync(file, "utf8"), before);
        }
    }
});
