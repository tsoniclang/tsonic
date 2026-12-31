import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { execute, runtime } from "../support/build.mjs";
import { installProvider } from "../../build/native-command.mjs";
import { executable, commandResult, commandsForInputs, supplyRuntime } from "./cli.mjs";
import { documentation } from "../../reader/tool.mjs";

const markers = 'import { attr, native } from "lang:attributes";\n';
// A declaration names its native function, which comes from the native file by an ordinary import.
function binding(file, names) {
    return markers + `import { ${names.map(name => `${name} as native_${name}`).join(", ")} } from "./${file}.rs";\n`;
}
const plain = name =>
    `attr(native({ binds: native_${name}, thread: "any", requires: "nothing", fails: false, reenters: false }));\n`;

function project(folder, library = false) {
    function write(path, text) {
        const file = join(folder, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
    }
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    write(
        "Cargo.toml",
        `[package]
name="app"
version="0.1.0"
edition="2024"
${library ? '[lib]\npath="out/rust/lib.rs"' : '[[bin]]\nname="app"\npath="out/rust/main.rs"'}
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
calc={path="math",package="reader-math"}
`,
    );
    write("math/Cargo.toml", '[package]\nname="reader-math"\nversion="1.2.3"\nedition="2024"');
    write(
        "math/src/lib.rs",
        "pub fn twice(n:i32)->i32 {n*2} pub fn take<T: Clone>(value:T)->T { value } pub mod more {pub fn inc(n:i32)->i32 {n+1}}",
    );
    supplyRuntime(folder);
    const lock = execute(folder, "cargo", ["generate-lockfile", "--offline"]);
    assert.equal(lock.status, 0, lock.stderr);
    nativeFiles(write);
    write(
        "src/main.ts",
        `import { render } from "./render";
import { shared } from "./shared";
import { make } from "./make";
import { unused } from "./unused";
import { twice, take } from "calc";
import { inc } from "calc::more";
export function main(): void {
    const message = take<string>("ready");
    const result = render(shared(twice(inc(take<int32>(make(8).left)))));
}
`,
    );
    return write;
}

test("reached siblings share a probe, repeated package modules have one manifest row", async () => {
    const dir = temporaryDirectory("rust native ");
    const cli = await executable();
    const app = join(dir, "app");
    const write = project(app);
    const run = mode => spawnSync(process.execPath, [cli, mode], { cwd: app, encoding: "utf8" });
    const build = run("build");
    assert.equal(build.status, 0, build.stderr);
    const root = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    const mounted = name => {
        const row = new RegExp(`#\\[path = "\\.\\./\\.\\./src/${name}\\.rs"\\] mod (\\w+);`).exec(root);
        assert.ok(row, name);
        return row[1];
    };
    assert.ok(root.includes(`crate::${mounted("render")}::render(`));
    assert.ok(root.includes(`crate::${mounted("shared")}::shared(`));
    assert.ok(readFileSync(join(app, "out/rust/tsonic_types.rs"), "utf8").includes(`crate::${mounted("data")}::Pair`));
    assert.match(root, /calc::take::<i32>\(/);
    assert.match(root, /calc::take::<String>\(/);
    assert.doesNotMatch(root, /::unused\(/);
    const { packages } = JSON.parse(readFileSync(join(app, "out/rust/manifest.json"), "utf8"));
    const rows = packages.filter(row => row.name === "reader-math");
    assert.equal(rows.length, 1);
    assert.equal(rows[0].version, "1.2.3");
    assert.match(rows[0].checksum, /^[0-9a-f]{64}$/);
    write("src/render.rs", "pub fn render(n:i32)->i64 {n as i64}");
    const check = run("check");
    assert.equal(check.status, 1, check.stderr);
    assert.match(check.stderr, /render\.ts:.*RUST_LINK.*result/);
    assert.equal(readFileSync(join(app, "out/rust/main.rs"), "utf8"), root);
});

test("Rust traits have separate requirement rows and re-exported types remain usable in local signatures", async () => {
    const dir = temporaryDirectory("rust trait ");
    const cli = await executable();
    const write = project(dir, true);
    write("tsonic.json", JSON.stringify({ targets: { rust: { exports: { "src/main.ts": ["main"] } } } }));
    write(
        "math/src/lib.rs",
        `pub mod api {
    pub struct Value(pub u32);
    pub fn make(n: u32) -> Value { Value(n) }
    pub trait Length { fn count(&self) -> u32; fn reset(&mut self); }
}
pub use api::Value;
`,
    );
    write(
        "src/native.rs",
        `pub struct Hidden<T>(T);
pub fn count(_: impl Sized, n: u32) -> u32 { n }
`,
    );
    write(
        "src/main.ts",
        `import { type Length, type Value, make } from "calc::api";
import { count as nativeCount } from "./native.rs";
import { str } from "std::primitive";
import { from_utf8 } from "std::str";
import { attr, native } from "lang:attributes";

attr(native({ binds: nativeCount, thread: "any", requires: "nothing", fails: false, reenters: false }));
declare function count(value: uint32, n: uint32): uint32;

export function main(): uint32 {
    const v: Value = make(3);
    const text = from_utf8(str.as_bytes("abc"));
    return count(0, str.as_bytes(text).len());
}
`,
    );
    commandResult([process.execPath, cli], dir, "check", 0);
});

test("an installed package accepts a detached future but refuses one capturing its argument", async () => {
    const dir = temporaryDirectory("rust installed ");
    const cli = await executable();
    const app = join(dir, "app");
    const write = project(app);
    const packageInfo = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
    packageInfo.dependencies.provider = "*";
    write("package.json", JSON.stringify(packageInfo));
    const root = "node_modules/provider/";
    write(root + "package.json", JSON.stringify({ name: "provider", version: "1.2.3" }));
    write(root + "tsonic.json", JSON.stringify({ name: "test:", targets: ["rust"] }));
    write(
        root + "Cargo.toml",
        '[package]\nname="reader-math"\nversion="1.2.3"\nedition="2024"\n[lib]\npath="src/native.rs"',
    );
    write(
        "Cargo.toml",
        readFileSync(join(app, "Cargo.toml"), "utf8").replace('path="math"', 'path="node_modules/provider"'),
    );
    write(root + "src/native.rs", "pub mod left; pub mod right;");
    const future = (name, fails) =>
        binding(name, [name]) +
        `attr(native({ binds: native_${name}, fails: ${fails}, thread: "program", requires: "nothing", reenters: false }));
export declare function ${name}(text: string): Task<void>;`;
    for (const name of ["left", "right"]) {
        write(root + "src/" + name + ".ts", future(name, false));
        write(
            root + "src/" + name + ".rs",
            "pub fn " +
                name +
                "(text: &str) -> impl std::future::Future<Output=std::io::Result<()>> + use<> { std::future::ready(Ok(())) }",
        );
    }
    write(
        "src/main.ts",
        `import { left } from "test:left";
import { right } from "test:right";
export async function main(): Task<void> { await left("one"); await right("two"); }`,
    );
    const build = () => spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    const accepted = build();
    assert.equal(accepted.status, 0, accepted.stderr);
    const text = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    for (const side of ["left", "right"]) {
        assert.ok(text.includes("calc::" + side + "::" + side + "("));
    }
    // Immediate failure and completion failure must be checked on opposite sides of task creation.
    write(
        root + "src/right.rs",
        `pub fn right(_: &str) -> std::io::Result<impl std::future::Future<Output=std::io::Result<()>> + use<>> {
        let at = std::env::var("FAIL_AT").unwrap_or_default();
        if at == "entry" { return Err(std::io::Error::other("entry fault")); }
        Ok(async move {
            if at == "poll" { return Err(std::io::Error::other("poll fault")); }
            Ok(())
        })
    }`,
    );
    const missing = build();
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /right\.ts:.*RUST_LINK.*fallible native call needs a failure edge/);
    write(root + "src/right.ts", future("right", true));
    const both = build();
    assert.equal(both.status, 0, both.stderr);
    const client = readFileSync(join(app, "Cargo.toml"), "utf8")
        .replace('path="out/rust/main.rs"', 'path="app/out/rust/main.rs"')
        .replace('path="node_modules/provider"', 'path="app/node_modules/provider"')
        .replace('path="node_modules/@tsonic/platform-rust"', 'path="app/node_modules/@tsonic/platform-rust"')
        .replace('path="node_modules/@tsonic/rust/runtime"', 'path="app/node_modules/@tsonic/rust/runtime"');
    writeFileSync(join(dir, "Cargo.toml"), client);
    for (const at of ["", "entry", "poll"]) {
        const run = execute(dir, "cargo", ["run", "--offline", "--quiet"], { FAIL_AT: at });
        assert.equal(run.status, at ? 1 : 0, run.stderr);
        if (at) {
            assert.ok(run.stderr.includes(at + " fault"), run.stderr);
        }
    }
    write(
        root + "src/left.rs",
        "pub fn left(text: &str) -> impl std::future::Future<Output=()> + '_ { async move { let _ = text.len(); } }",
    );
    const refused = build();
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /RUST_LINK/);
});

function nativeFiles(write) {
    for (const name of ["render", "shared", "unused"]) {
        write(
            "src/" + name + ".ts",
            binding(name, [name]) + plain(name) + `export declare function ${name}(n: int32): int32;`,
        );
    }
    write(
        "src/data.ts",
        binding("data", ["Pair"]) +
            `import { Copy } from "lang:capabilities";
attr(native({ binds: native_Pair, category: "value" }));
export declare class Pair implements Copy { left: int32; }`,
    );
    write(
        "src/data.rs",
        "#[derive(Clone, Copy)] pub struct Pair { pub left: i32 } pub fn make(n:i32)->Pair { Pair { left:n } }",
    );
    write(
        "src/make.ts",
        binding("data", ["make"]) +
            'import { Pair } from "./data";\n' +
            plain("make") +
            "export declare function make(n: int32): Pair;",
    );
    write("src/render.rs", "pub fn render(n:i32)->i32 {n}");
    write("src/shared.rs", "pub fn shared(n:i32)->i32 {n/2}");
    write("src/unused.rs", "pub fn unused(n:i32)->i32 {n}");
}

test("a macro implementation discharges the bound only for its closed scalar", async () => {
    const app = temporaryDirectory("rust trait ");
    const write = project(app);
    write(
        "src/lane.ts",
        binding("lane", ["width"]) +
            `attr(native({ binds: native_width, types: [{ takes: "any" }], fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function width<T extends int32 | int64>(): uint32;`,
    );
    write(
        "src/lane.rs",
        `
        pub trait Width {}
        macro_rules! accept { ($ty:ty) => { impl Width for $ty {} }; }
        accept!(i32);
        pub fn width<T: Width>() -> u32 { std::mem::size_of::<T>() as u32 }
    `,
    );
    const cli = await executable();
    function build(type) {
        write(
            "src/main.ts",
            'import { width } from "./lane"; export function main(): void { const n = width<' + type + ">(); }",
        );
        return spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    }
    const accepted = build("int32");
    assert.equal(accepted.status, 0, accepted.stderr);
    const missing = build("int64");
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /RUST_LINK.*requires .*Width/);
});

test("a native closure can borrow a function during the call", async () => {
    const app = temporaryDirectory("rust callback ");
    const write = project(app);
    write(
        "src/run.ts",
        binding("run", ["run"]) +
            `attr(native({ binds: native_run, thread: "program", requires: "nothing" }),
    { visit: native({ escapes: "no", calls: ["during", "repeated"], accepts: "passes" }) });
export declare function run(visit: (word: string) => void): void;`,
    );
    write(
        "src/run.rs",
        `use tsonic_runtime::{Text, Failure};
/// tsonic:loop
pub fn run(mut visit: impl FnMut(Text) -> Result<(), Failure>) -> Result<(), Failure> { visit(Text) }`,
    );
    write(
        "src/main.ts",
        'import { run } from "./run"; export function main(): void { run((word: string): void => {}); }',
    );
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const code = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    assert.match(code, /::run\(\{ let /);
    assert.doesNotMatch(code, /Held::new/);
});

test("static methods with the same name retain distinct owners without instances", async () => {
    const app = temporaryDirectory("rust static ");
    const write = project(app);
    const operation = 'native({ thread: "program", requires: "nothing", fails: false, reenters: false })';
    const names = ["First", "Second"];
    write(
        "src/values.ts",
        binding("values", names) +
            names
                .map(
                    n => `attr(native({ binds: native_${n}, category: "owner", release: "platform" }),
    { read: ${operation} });
export declare class ${n} { static read(): int32; }`,
                )
                .join("\n"),
    );
    write(
        "src/values.rs",
        names.map((n, i) => `pub struct ${n}; impl ${n} { pub fn read() -> i32 { ${i} } }`).join("\n"),
    );
    write(
        "src/main.ts",
        'import { First, Second } from "./values"; export function main(): void { if (First.read() === Second.read()) throw new Error("owner"); }',
    );
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    const code = readFileSync(join(app, "out/rust/main.rs"), "utf8");
    for (const name of names) {
        assert.ok(code.includes("::" + name + "::read()"));
    }
});

test("an unreachable first overload keeps its source position", async () => {
    const app = temporaryDirectory("rust overload ");
    const write = project(app);
    const tag = name => `attr(native({ binds: native_${name}, thread: "any", requires: "nothing" }));\n`;
    write(
        "src/tag.ts",
        binding("tag", ["tag", "tag_1"]) +
            tag("tag") +
            "export declare function tag(v: string): string;\n" +
            tag("tag_1") +
            "export declare function tag(v: int32): string;",
    );
    write(
        "src/tag.rs",
        "pub fn tag(_: &str) -> String { String::new() } pub fn tag_1(n:i32) -> String { n.to_string() }",
    );
    write(
        "src/main.ts",
        'import { tag } from "./tag"; export function main(): void { if (tag(7) !== "7") throw new Error("tag"); }',
    );
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /::tag_1\(/);
});

test("native Send and Sync need the corresponding closed language proof", async () => {
    const app = temporaryDirectory("rust proofs ");
    const write = project(app);
    write("src/lane.rs", "pub fn width<T: Send + Sync>() -> u32 { std::mem::size_of::<T>() as u32 }");
    const cli = await executable();
    function build(bound, type) {
        write(
            "src/lane.ts",
            binding("lane", ["width"]) +
                `import { Send, Sync } from "lang:capabilities";
attr(native({ binds: native_width, types: [{ takes: "any" }], thread: "any", requires: "nothing" }));
export declare function width<T extends ${bound}>(): uint32;`,
        );
        write(
            "src/main.ts",
            'import { width } from "./lane"; ' +
                "class Cell { value: int32; constructor() { this.value = 0; } } " +
                "export function main(): void { const n = width<" +
                type +
                ">(); }",
        );
        return spawnSync(process.execPath, [cli, "build"], { cwd: app, encoding: "utf8" });
    }
    const good = build("Send & Sync", "Cell");
    assert.equal(good.status, 0, good.stderr);
    // Only this function asks for the capabilities of this class. The libraries of the program prove int32 themselves.
    for (const [bound, missing] of [
        ["Send", "Sync"],
        ["Sync", "Send"],
    ]) {
        const result = build(bound, "Cell");
        assert.equal(result.status, 1, result.stderr);
        assert.match(result.stderr, new RegExp("RUST_LINK.*requires .*" + missing));
    }
});

test("the adapter lends a temporary option containing a copied native handle", async () => {
    const app = temporaryDirectory("rust option ");
    const write = project(app);
    const facts = 'thread: "program", requires: "nothing", fails: false, reenters: false';
    write(
        "src/port.ts",
        binding("port", ["Port", "make", "send"]) +
            `import { Copy } from "lang:capabilities";
attr(native({ binds: native_Port, category: "handle", identity: true }));
export declare class Port implements Copy {}
attr(native({ binds: native_make, ${facts} }));
export declare function make(): Port;
attr(native({ binds: native_send, ${facts} }), { port: native({ escapes: "no" }) });
export declare function send(port: Port | null): boolean;`,
    );
    write(
        "src/port.rs",
        `#[derive(Clone, PartialEq)] pub struct Port;
pub fn make() -> Port { Port }
pub fn send(port: &Option<Port>) -> bool { port.is_some() }`,
    );
    write(
        "src/main.ts",
        `import { make, send } from "./port";
export function main(): void {
    const item = make();
    if (!send(item) || send(null) || !send(item)) throw new Error("port");
}`,
    );
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /::send\(&\(\w+\)\.cloned\(\)\)/);
});

test("owned nullable scalars use Rust Option by value", async () => {
    const app = temporaryDirectory("rust scalar option ");
    const write = project(app);
    write(
        "src/set.ts",
        binding("set", ["set"]) +
            `attr(native({ binds: native_set, thread: "any", requires: "nothing" }));
export declare function set(flag: owned<boolean | null>, size: owned<uint32 | null>): void;`,
    );
    write("src/set.rs", "pub fn set(_flag: Option<bool>, _size: Option<u32>) {}");
    write(
        "src/main.ts",
        'import { set } from "./set"; export function main(): void { set(true, null); set(null, 3); }',
    );
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
});

test("native Text distinguishes a shared read from a consumed handle", async () => {
    const app = temporaryDirectory("rust owned text ");
    const write = project(app);
    write(
        "src/path.ts",
        binding("path", ["put"]) +
            `attr(native({ binds: native_put, thread: "any", requires: "nothing" }));
export declare function put(a: string, b: owned<string>): void;`,
    );
    write("src/path.rs", "use tsonic_runtime::Text; pub fn put(_a: &Text, _b: Text) {}");
    write("src/main.ts", 'import { put } from "./path"; export function main(): void { put("old", "new"); }');
    const result = spawnSync(process.execPath, [await executable(), "build"], { cwd: app, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
});

test("each Rustdoc output is fresh and shares the build products of Cargo", () => {
    const folder = temporaryDirectory("rustdoc reuse ");
    const write = project(folder);
    write("math/build.rs", "fn main() {}");
    const products = () =>
        readdirSync(join(folder, "target/tsonic/read/build"), { recursive: true }).filter(name =>
            name.endsWith("/output"),
        );
    const inspect = (alias, modules) => {
        const result = documentation(folder, alias, folder, modules);
        assert.equal(result[0], "");
        return result;
    };
    assert.ok(inspect("calc", []).includes("twice"));
    const initial = products();
    assert.equal(initial.length, 1);
    write("src/helper.rs", "pub fn direct(n: i32) -> i32 { calc::twice(n) }");
    assert.ok(inspect("", ["helper", "src/helper.rs"]).includes("direct"));
    // The crate and a module of the project are two Cargo workspaces. Each builds its own products once.
    const both = products();
    write("src/helper.rs", "pub fn second(n: i32) -> i32 { calc::twice(n) }");
    assert.ok(inspect("", ["helper", "src/helper.rs"]).includes("second"));
    assert.deepEqual(products(), both);
    write("math/src/lib.rs", "pub fn changed() {}");
    assert.ok(inspect("calc", []).includes("changed"));
});

test("a mismatched native field fails at the declaration before output", async () => {
    const app = temporaryDirectory("rust native field ");
    const cli = await executable();
    const write = project(app);
    write(
        "src/data.rs",
        "#[derive(Clone, Copy)] pub struct Pair { pub left: i64 } pub fn make(n:i32)->Pair { Pair { left:n.into() } }",
    );
    for (const mode of ["check", "build"]) {
        const run = spawnSync(process.execPath, [cli, mode], { cwd: app, encoding: "utf8" });
        assert.notEqual(run.status, 0, run.stdout);
        assert.match(run.stderr, /data\.ts:.*RUST_LINK.*left.*int32.*int64/);
        assert.throws(() => readFileSync(join(app, "out/rust/main.rs")), { code: "ENOENT" });
    }
});

test("private containment needs no Rust field but a public readonly field does", async () => {
    const app = temporaryDirectory("rust field visibility ");
    const cli = await executable();
    const write = project(app);
    write(
        "src/data.ts",
        binding("data", ["Pair"]) +
            `import { Copy } from "lang:capabilities";
attr(native({ binds: native_Pair, category: "value" }));
export declare class Pair implements Copy {
        readonly left: int32;
        private holds: int32;
    }`,
    );
    const check = () => spawnSync(process.execPath, [cli, "check"], { cwd: app, encoding: "utf8" });
    const valid = check();
    assert.equal(valid.status, 0, valid.stderr);
    write("src/data.rs", "#[derive(Clone, Copy)] pub struct Pair {} pub fn make(_n:i32)->Pair { Pair {} }");
    const missing = check();
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /data\.ts:.*RUST_LINK.*lacks public field left/);
});

test("the manifest distinguishes async entries, returned tasks and ordinary values", async () => {
    for (const command of await commandsForInputs()) {
        const root = temporaryDirectory("rust export flags ");
        const write = project(root, true);
        const exports = { "src/main.ts": ["work", "later", "plain"] };
        write("tsonic.json", JSON.stringify({ targets: { rust: { exports } } }));
        write(
            "src/main.ts",
            `export async function work(): Task<int32> { return 4; }
export function later(): Task<int32> { return work(); }
export function plain(): int32 { return 2; }`,
        );
        commandResult(command, root, "build", 0);
        const data = JSON.parse(readFileSync(join(root, "out/rust/manifest.json"), "utf8"));
        assert.deepEqual(
            data.exports.map(e => [e.symbol, e.fails, e.waits, e.task]),
            [
                ["work", true, true, false],
                ["later", false, false, true],
                ["plain", false, false, false],
            ],
        );
    }
});

// Rust HLD version rules and command project contract. The parent owns the path.
test("workspace inheritance in a real application honors versions and the installed runtime", async () => {
    for (const command of await commandsForInputs()) {
        const root = temporaryDirectory("rust inherited application ");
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
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`;
        write("src/main.ts", "export function main(): void {}");
        write("Cargo.toml", member);
        writeFileSync(file, parent);
        const lock = execute(root, "cargo", ["generate-lockfile", "--offline"]);
        assert.equal(lock.status, 0, lock.stderr);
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
            write("other/lib.rs", "");
            writeFileSync(file, wrong);
            const report = commandResult(command, child, "build", 1);
            assert.match(report, /RUST_VERSION/);
            assert.match(report, expected);
            assert.equal(readFileSync(generated, "utf8"), good);
        }
    }
});

test("the Cargo reader admits both mutable elements and whole mutable inputs", async () => {
    for (const command of await commandsForInputs()) {
        const app = temporaryDirectory("rust mut slice "),
            write = project(app);
        write("math/src/lib.rs", "pub fn change(a:&mut [i32], b:&mut i32) { a[0]=7; *b=8; }");
        write(
            "src/main.ts",
            'import { change } from "calc"; export function main(): void { let a: int32[] = [1]; let b: int32 = 0; change(a.slice(0), b); }',
        );
        commandResult(command, app, "build", 0);
    }
});
// Shared LLD 24 names. Native paths retain exact identifiers, including a pair
// that would collide if every non-ASCII character became an underscore.
test("two distinct Unicode Rust functions keep their names at the call site", async () => {
    for (const command of await commandsForInputs()) {
        const app = temporaryDirectory("rust unicode provider ");
        const write = project(app);
        write("math/src/lib.rs", "pub fn café()->i32 { 17 } pub fn cafè()->i32 { 25 }");
        write(
            "src/main.ts",
            'import { café, cafè } from "calc";\n' +
                'export function main(): void { if (café() + cafè() !== 42) throw new Error("names"); }',
        );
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
        const app = temporaryDirectory("rust link details ");
        const write = project(app);
        write(
            "src/main.ts",
            'import { render } from "./render";\n' + "export function main(): void { const value = render(2); }",
        );
        write("src/render.rs", "pub fn render(n:i32)->i32 { n }");
        commandResult(command, app, "build", 0);
        const path = join(app, "out/rust/main.rs");
        const before = readFileSync(path, "utf8");
        for (const [native, where, actual] of [
            [
                "pub fn render(n:i32)->i64 { n as i64 }",
                /result/i,
                /\([^)]*\b(?:i32|int32)\b[^)]*\)\s*(?:->|:|=>)\s*(?:int64|i64)\b/,
            ],
            [
                "pub fn render(n:i64)->i32 { n as i32 }",
                /input|parameter/i,
                /\([^)]*\b(?:i64|int64)\b[^)]*\)\s*(?:->|:|=>)\s*(?:int32|i32)\b/,
            ],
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
        const app = temporaryDirectory("rust tuples ");
        const write = project(app);
        const tuple = length => "(" + Array(length).fill("i32").join(",") + ")";
        write(
            "math/src/lib.rs",
            `
pub fn take(v: ${tuple(12)}) -> i32 { v.11 }
pub fn make() -> ${tuple(12)} { (1,2,3,4,5,6,7,8,9,10,11,12) }
pub fn many() -> ${tuple(13)} { unreachable!() }
pub fn absent() -> Option<Option<i32>> { None }
pub fn units() -> Vec<()> { vec![] }
pub fn nested() -> Result<Result<i32,String>,String> { Ok(Ok(1)) }
`,
        );
        write(
            "src/main.ts",
            'import { make, take } from "calc";\n' +
                "export function main(): void { const row = make(); const a = row.ninth; const b = take(row); }",
        );
        commandResult(command, app, "build", 0);
        assert.match(readFileSync(join(app, "out/rust/main.rs"), "utf8"), /\.11\b/);
        for (const [name, message] of [
            ["many", /named Rust struct/],
            ["absent", /Some\(None\).*enum/],
            ["units", /length/],
            ["nested", /one Result/],
        ]) {
            write("src/main.ts", `import { ${name} } from "calc";\nexport function main(): void { ${name}(); }`);
            const report = commandResult(command, app, "check", 1);
            assert.match(report, /main\.ts:.*LINK10/);
            assert.match(report, message);
        }
    }
});

test("private and public native C names are reserved before output", async () => {
    for (const command of await commandsForInputs()) {
        const app = temporaryDirectory("rust symbols ");
        const write = project(app);
        write(
            "src/render.rs",
            `
pub fn render(n:i32)->i32 { n }
#[unsafe(no_mangle)] pub extern "C" fn exposed() {}
#[doc(hidden)] #[unsafe(export_name="occupied")] fn private() {}
`,
        );
        const main = name => `import { attr, cname } from "lang:attributes";
import { render } from "./render";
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

async function platformProject(context, name, source) {
    const libs = process.env.TSONIC_LIBS ?? fileURLToPath(new URL("../../../../libs", import.meta.url));
    const dir = temporaryDirectory("rust-" + name + "-");
    const dependencies = await installProvider(dir, runtime, libs);
    mkdirSync(join(dir, "src"));
    const write = (name, text) => writeFileSync(join(dir, name), text);
    write("src/main.ts", source);
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    write("package.json", JSON.stringify({ name, private: true, dependencies }));
    write(
        "Cargo.toml",
        `[package]
name = "${name}"
version = "0.1.0"
edition = "2024"
[[bin]]
name = "${name}"
path = "out/rust/main.rs"
[dependencies]
tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
platform_rust = { path = "node_modules/@tsonic/platform-rust" }
libc = "0.2"
`,
    );
    const lock = execute(dir, "cargo", ["generate-lockfile", "--offline"]);
    assert.equal(lock.status, 0, lock.stderr);
    return dir;
}

test("Rust resolves common allocation and pointer contracts with their native providers", async context => {
    const dir = await platformProject(
        context,
        "memory",
        `import { Allocation } from "common:allocation";
import { Heap, Pointer, readVolatile, writeVolatile } from "common:pointers";
import { unsafe } from "lang:unsafe";
import { attr, native } from "lang:attributes";
import { compare } from "./addresses.rs";
attr(native({ binds: compare, thread: "any", requires: "nothing", fails: false, reenters: false }),
    { a: native({ escapes: "no" }), b: native({ escapes: "no" }) });
declare function present(a: Pointer<int8>, b: Pointer<int8> | null): boolean;
export function memory(a: Allocation<int32, int32>, h: Heap<int32>): void {}
export function main(): void {
    const heap = new Heap<int8>();
    const p = heap.allocate(1);
    try {
        const value: int8 = -127;
        unsafe(() => writeVolatile(p, value));
        if (unsafe(() => readVolatile(p)) !== value || !present(p, null) || present(p, p)) {
            throw new Error("pointer conversion");
        }
    } finally {
        unsafe(() => heap.release(p, 1));
    }
}`,
    );
    // The native boundary only observes nullness. Neither signature reads through
    // either address. The second deliberately has the wrong width and must be refused.
    writeFileSync(
        join(dir, "src/addresses.rs"),
        "pub fn compare(a: *mut i8, b: *const i8) -> bool { !a.is_null() && b.is_null() }",
    );
    const command = [process.execPath, await executable()];
    commandResult(command, dir, "check", 0);
    const file = join(dir, "src/addresses.rs");
    writeFileSync(file, "pub fn compare(a: *mut i16, b: *const i8) -> bool { !a.is_null() && b.is_null() }");
    assert.match(commandResult(command, dir, "check", 1), /RUST_LINK.*native address/);
});

test("Rust shutdown saves work only after an accepted failure", async context => {
    const shared = new URL("../../../cli/command/test/shutdown.mjs", import.meta.resolve("@tsonic/host/build"));
    const { shutdown } = await import(shared);
    const command = await executable();
    for (const item of shutdown) {
        const dir = await platformProject(context, item.name, item.source);
        const built = execute(dir, process.execPath, [command, "build"]);
        assert.equal(built.status, 0, built.stderr);
        const run = execute(dir, "cargo", ["run", "--offline", "--locked", "--quiet"]);
        assert.equal(run.status, item.code, item.name + " " + run.stderr);
        assert.equal(readFileSync(join(dir, "trace"), "utf8"), item.trace, item.name);
        if (item.error) {
            assert.ok(run.stderr.split("\n").includes(item.error), run.stderr);
        } else {
            assert.equal(run.stderr, "", item.name);
        }
    }
});

test("a native file beside a folder and two paths with one Rust spelling keep their own calls", async () => {
    for (const command of await commandsForInputs()) {
        const dir = temporaryDirectory("rust paths ");
        const write = project(dir);
        const imports = [];
        for (const [i, path] of ["pair", "pair/item", "pair_item"].entries()) {
            write(
                `src/${path}.ts`,
                binding(path.split("/").at(-1), ["read"]) + plain("read") + "export declare function read(): int32;",
            );
            write(`src/${path}.rs`, `pub fn read() -> i32 { ${i} }`);
            imports.push(`import { read as read${i} } from "./${path}";`);
        }
        write(
            "src/main.ts",
            imports.join("\n") +
                `
export function main(): void {
    if (read0() !== 0 || read1() !== 1 || read2() !== 2) throw new Error("wrong native file");
}`,
        );
        commandResult(command, dir, "check", 0);
        commandResult(command, dir, "build", 0);
        const run = execute(dir, "cargo", ["run", "--quiet", "--offline", "--locked"]);
        assert.equal(run.status, 0, run.stderr);
        assert.equal(run.stderr, "");
    }
});

test("a reached platform call on a descriptor requires the application's own libc edge and uses its alias", async () => {
    for (const command of await commandsForInputs()) {
        const folder = temporaryDirectory("rust direct libc ");
        const write = project(folder);
        const path = join(folder, "Cargo.toml");
        const manifest = readFileSync(path, "utf8").replace('libc="0.2"', "");
        write("Cargo.toml", manifest);
        write(
            "src/main.ts",
            'import { statFile } from "platform:descriptor"; export function main(): void { statFile(0); }',
        );
        const lock = () => {
            const result = execute(folder, "cargo", ["generate-lockfile", "--offline"]);
            assert.equal(result.status, 0, result.stderr);
        };
        lock();
        for (const action of ["check", "build"]) {
            const output = commandResult(command, folder, action, 1);
            assert.match(output, /RUST_LINK .*cargo add libc@0\.2\b/);
            assert.doesNotMatch(output, /cargo fetch/);
            assert.equal(readFileSync(path, "utf8"), manifest);
        }
        write("Cargo.toml", manifest + 'os_calls={package="libc",version="0.2"}\n');
        lock();
        commandResult(command, folder, "build", 0);
        const generated = join(folder, "out/rust");
        const code = readdirSync(generated, { recursive: true })
            .filter(name => name.endsWith(".rs"))
            .map(name => readFileSync(join(generated, name), "utf8"))
            .join("\n");
        assert.match(code, /os_calls::/);
        const built = execute(folder, "cargo", ["check", "--locked", "--offline"]);
        assert.equal(built.status, 0, built.stderr);
    }
});

test("a package imports a different version from the application's native dependency", async () => {
    const command = [process.execPath, await executable()];
    const folder = temporaryDirectory("rust indirect crate ");
    const write = project(folder);
    const pkg = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
    pkg.dependencies.peer = "1.0.0";
    write("package.json", JSON.stringify(pkg));
    write("node_modules/peer/package.json", JSON.stringify({ name: "peer", version: "1.0.0" }));
    write("node_modules/peer/tsonic.json", JSON.stringify({ name: "peer:", targets: ["rust"] }));
    const name = "dep with spaces";
    write(
        "node_modules/peer/Cargo.toml",
        `[package]
name="peer"
version="1.0.0"
edition="2024"
[dependencies]
selected={package="reader-math",path="${name}"}
`,
    );
    write("node_modules/peer/src/lib.rs", "pub fn local() -> i32 { selected::value() }");
    write(
        "node_modules/peer/" + name + "/Cargo.toml",
        '[package]\nname="reader-math"\nversion="2.0.0"\nedition="2024"',
    );
    write("node_modules/peer/" + name + "/src/lib.rs", "pub fn value() -> i32 { 2 }");
    write(
        "node_modules/peer/src/read.ts",
        `import { value } from "selected";
export function plain(): int32 { return 0; }
export function read(): int32 { return value(); }`,
    );
    const projectManifest = readFileSync(join(folder, "Cargo.toml"), "utf8") + 'peer={path="node_modules/peer"}\n';
    write("Cargo.toml", projectManifest);
    const lock = execute(folder, "cargo", ["generate-lockfile", "--offline"]);
    assert.equal(lock.status, 0, lock.stderr);
    write("src/main.ts", 'import { plain } from "peer:read"; export function main(): void { plain(); }');
    commandResult(command, folder, "check", 0);
    write("src/main.ts", 'import { read } from "peer:read"; export function main(): void { read(); }');
    const failure = commandResult(command, folder, "build", 1);
    assert.match(failure, /RUST_LINK .*cargo add --path 'node_modules\/peer\/dep with spaces' --rename selected/);
});
