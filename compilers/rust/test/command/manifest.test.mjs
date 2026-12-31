import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import {
    copyFileSync,
    cpSync,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    realpathSync,
    writeFileSync,
} from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { commandResult, commandsForInputs, supplyRuntime } from "./cli.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { symlink } from "node:fs/promises";
import { createHash } from "node:crypto";
import { archive, manifest, roots, version } from "../../reader/tool.mjs";

test("staging without the backend API reports the build step before creating any output", async () => {
    const root = temporaryDirectory("rust unbuilt ");
    const scripts = join(root, "build");
    mkdirSync(scripts);
    await symlink(fileURLToPath(new URL("../../node_modules", import.meta.url)), join(root, "node_modules"), "dir");
    for (const file of ["command-package.mjs", "target-sources.mjs"]) {
        copyFileSync(new URL("../../build/" + file, import.meta.url), join(scripts, file));
    }
    const destination = join(root, "command");
    const result = spawnSync(process.execPath, [join(scripts, "command-package.mjs"), destination], {
        encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /npm run build -- --runtime/);
    assert.equal(existsSync(destination), false);
});

test("the command package finds its native files through linked script and output folders", async () => {
    const folder = temporaryDirectory("tsonic-rust-command-");
    const scripts = join(folder, "scripts"),
        parent = join(folder, "deep", "inside"),
        link = join(folder, "link");
    await symlink(fileURLToPath(new URL("../../build", import.meta.url)), scripts, "dir");
    mkdirSync(parent, { recursive: true });
    await symlink(parent, link, "dir");
    const { commandPackage } = await import(join(scripts, "command-package.mjs"));
    const { hostFile } = await import(join(scripts, "bootstrap.mjs"));
    const { sources, output } = await commandPackage(join(link, "package"));
    const emitted = join(output, "out/js");
    const from = hostFile(sources, "src/backend/libraries/bytes.ts", emitted);
    const bytes = await import(join(parent, "package/out/js", from));
    assert.equal(bytes.input, (await import("../../reader/bytes.mjs")).input);
});

function fields(toml) {
    const folder = temporaryDirectory("tsonic-rust-manifest-");
    writeFileSync(join(folder, "Cargo.toml"), toml);
    return manifest(folder);
}

// One command asks Cargo once for each folder, so every changed manifest stands in a folder of its own.
function changed(folder, path, text) {
    const copy = temporaryDirectory("tsonic-rust-manifest-");
    cpSync(folder, copy, { recursive: true });
    writeFileSync(join(copy, path), text);
    return copy;
}

test("the runtime is the crate in the installed backend", () => {
    const head =
        '[package]\nname="app"\nedition = "2024"\nrust-version = "1.98.1"\n[lib]\npath="lib.rs"\n[dependencies]\n';
    const folder = temporaryDirectory("tsonic-rust-path-");
    const runtime = "node_modules/@tsonic/rust/runtime";
    mkdirSync(join(folder, runtime), { recursive: true });
    writeFileSync(
        join(folder, runtime, "Cargo.toml"),
        `[package]\nname = "tsonic_runtime"\nversion = "${version()}"\n[lib]\npath="lib.rs"`,
    );
    const path = `tsonic_runtime = { path = "./${runtime}" }`;
    writeFileSync(join(folder, "Cargo.toml"), head + path);
    assert.deepEqual(manifest(folder), ["", "2024", "1.98.1", "tsonic_runtime", version()]);
    const other = changed(folder, "Cargo.toml", head + path.replace("{", '{ package = "other",'));
    assert.equal(manifest(other)[3], "");
    // npm installs the packages of a workspace in the folder of the workspace.
    const inner = join(folder, "members/app");
    mkdirSync(inner, { recursive: true });
    writeFileSync(join(inner, "Cargo.toml"), head + path.replace("./", "../../"));
    assert.deepEqual(manifest(inner), ["", "2024", "1.98.1", "tsonic_runtime", version()]);
    assert.equal(fields(head + 'tsonic_runtime = "1"')[3], "");
    assert.notEqual(fields(head + "tsonic_runtime = {")[0], "");
});

test("Cargo roots distinguish every binary from the library and ignore panic profiles", () => {
    const folder = temporaryDirectory("tsonic-rust-roots-");
    writeFileSync(
        join(folder, "Cargo.toml"),
        `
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
panic = "abort"`,
    );
    assert.deepEqual(roots(folder), ["", "tool", "dist/lib.rs", "src/other.rs", "dist/main.rs"]);
});

test("workspace fields and runtime paths resolve from the declaring root", () => {
    const root = temporaryDirectory("rust-workspace-");
    const folder = join(root, "members/app");
    const runtime = "members/app/node_modules/@tsonic/rust/runtime";
    mkdirSync(join(root, runtime), { recursive: true });
    writeFileSync(
        join(root, runtime, "Cargo.toml"),
        `[package]\nname="tsonic_runtime"\nversion="${version()}"\n[lib]\npath="lib.rs"`,
    );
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
name="app"
edition.workspace=true
rust-version.workspace=true
[lib]
path="lib.rs"
[dependencies]
tsonic_runtime.workspace=true`;
    const local = join(folder, "Cargo.toml");
    writeFileSync(local, child);
    const expected = ["", "2024", "1.98.1", "tsonic_runtime", version(), realpathSync(file)];
    assert.deepEqual(manifest(folder), expected);
    const inside = "members/app/Cargo.toml";
    const named = changed(root, inside, child.replace("[package]", '[package]\nworkspace="../.."'));
    const declaring = realpathSync(join(named, "Cargo.toml"));
    assert.deepEqual(manifest(join(named, "members/app")), [...expected.slice(0, -1), declaring]);
    const optional = changed(root, inside, child + "\ntsonic_runtime.optional=true");
    assert.equal(manifest(join(optional, "members/app"))[3], "");
    const missing = changed(root, "Cargo.toml", parent.replace('edition="2024"', ""));
    assert.match(manifest(join(missing, "members/app"))[0], /workspace.package.edition/);
});

// The entries of the common library in new settings. These projects do not install it.
const common = {
    autoImport: ["lang:defaults", "common:prelude"],
    slash: { module: "common:pattern", export: "literal" },
};
const withoutTools = { ...process.env, PATH: "" };

function setupText(lines) {
    assert.match(lines, /cargo init --bin --name app/);
    // An installation in a parent folder counts, so the command depends on where the test runs.
    assert.match(lines, /^(?:npm install @tsonic\/rust|cargo add --path \S*node_modules\/@tsonic\/rust\/runtime)$/m);
    assert.match(lines, /^(?:npm install|cargo add --path) \S*@tsonic\/platform-rust$/m);
    assert.match(lines, /cargo add libc@0\.2/);
    assert.match(lines, /cargo build --release/);
    assert.match(lines, /build scripts/);
    assert.match(lines, /procedural macros/);
    assert.equal(lines.split("https://tsonic.org/handbook/rust/build/").length, 2);
}

test("version, help and package creation need neither a Cargo project nor tools", async () => {
    for (const cmd of await commandsForInputs()) {
        const root = temporaryDirectory("rust fresh ");
        const info = commandResult(cmd, root, "--version", 0, withoutTools);
        assert.equal(info.trim(), "tsonic-rust " + version());
        assert.match(commandResult(cmd, root, "--help", 0, withoutTools), /tsonic-rust check/);
        setupText(commandResult(cmd, root, "help", 0, withoutTools));
        assert.deepEqual(readdirSync(root), []);
        setupText(commandResult(cmd, root, "new", 0, withoutTools));
        assert.deepEqual(readdirSync(root).sort(), ["src", "tsconfig.json", "tsonic.json"]);
        assert.deepEqual(JSON.parse(readFileSync(join(root, "tsonic.json"), "utf8")), {
            main: "src/main.ts",
            targets: ["rust"],
            ...common,
        });
        assert.match(readFileSync(join(root, "src/main.ts"), "utf8"), /export function main/);
        const config = JSON.parse(readFileSync(join(root, "tsconfig.json"), "utf8"));
        assert.deepEqual(config.compilerOptions.types, ["tsonic"]);
        assert.deepEqual(config.compilerOptions.paths, {
            "*": ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"],
        });
        assert.deepEqual(config.compilerOptions.moduleSuffixes, [".rust", ""]);
    }
});

test("new preserves the Cargo project and its sample", async () => {
    for (const cmd of await commandsForInputs()) {
        const root = temporaryDirectory("rust application ");
        execFileSync("cargo", ["init", "--vcs", "none", "--bin", "--name", "app"], { cwd: root, stdio: "pipe" });
        const read = name => readFileSync(join(root, name), "utf8");
        const cargo = read("Cargo.toml"),
            sample = read("src/main.rs");
        setupText(commandResult(cmd, root, "new", 0, withoutTools));
        assert.equal(read("Cargo.toml"), cargo);
        assert.equal(read("src/main.rs"), sample);
        assert.match(read("src/main.ts"), /export function main/);
        assert.equal(existsSync(join(root, "Cargo.lock")), false);
    }
});

function inspectionProject(kind) {
    const root = temporaryDirectory("rust inspect ");
    const write = (name, text) => writeFileSync(join(root, name), text);
    const runtime = "node_modules/@tsonic/rust/runtime";
    for (const dir of ["src", "math/src", runtime + "/src"]) {
        mkdirSync(join(root, dir), { recursive: true });
    }
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    supplyRuntime(root);
    const manifest = `[package]
name="app"
edition="2024"
version="0.1.0"
[[bin]]
name="app"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="${runtime}"}
calc={path="math"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`;
    write("Cargo.toml", manifest);
    write("math/Cargo.toml", '[package]\nname="calc"\nversion="1.0.0"\nedition="2024"\n[features]\nchanged=[]');
    write(
        "math/src/lib.rs",
        kind === "broken" ? "pub fn wrong( {" : '#[cfg(not(feature="changed"))] pub fn twice(n:i32)->i32 { n*2 }',
    );
    write(
        "src/main.ts",
        kind === "plain"
            ? "export function main(): void {}"
            : 'import { twice } from "calc"; export function main(): void { const n = twice(2); }',
    );
    if (kind !== "absent" && kind !== "plain") {
        execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: root, stdio: "pipe" });
    }
    if (kind === "unfetched") {
        write("Cargo.toml", manifest + 'no_such_tsonic_crate="1"\n');
    }
    return { root, manifest, write };
}

test("a plain application needs the Rust tools for both check and build before inspecting the lock", async () => {
    for (const cmd of await commandsForInputs()) {
        const { root, manifest } = inspectionProject("plain");
        for (const action of ["check", "build"]) {
            const message = commandResult(cmd, root, action, 1, { ...withoutTools, RUSTC: "" });
            assert.equal(message.match(/RUST_VERSION/g)?.length, 1);
            assert.match(message, /rustc .*rustup toolchain install 1\.98\.1/);
            assert.doesNotMatch(message, /cargo fetch/);
        }
        assert.equal(existsSync(join(root, "out")), false);
        assert.equal(readFileSync(join(root, "Cargo.toml"), "utf8"), manifest);
        assert.equal(existsSync(join(root, "Cargo.lock")), false);
        assert.equal(existsSync(join(root, "target")), false);
    }
});

test("check and build both report missing locked inputs and a broken crate", async () => {
    for (const cmd of await commandsForInputs()) {
        for (const [kind, message] of [
            ["absent", /Cargo\.lock|lock file/],
            ["unfetched", /no_such_tsonic_crate/],
            ["broken", /unclosed delimiter/],
        ]) {
            const { root } = inspectionProject(kind);
            const lock = join(root, "Cargo.lock");
            const original = kind === "absent" ? null : readFileSync(lock);
            for (const action of ["check", "build"]) {
                const output = commandResult(cmd, root, action, 1);
                assert.match(output, /tsonic\.json RUST_LINK/);
                assert.match(output, message);
                if (kind !== "broken") {
                    assert.match(output, /cargo fetch/);
                }
                assert.equal(existsSync(join(root, "out")), false);
                if (original === null) {
                    assert.equal(existsSync(lock), false);
                } else {
                    assert.deepEqual(readFileSync(lock), original);
                }
            }
        }
    }
});

test("a feature change invalidates the crate answer for check and build", async () => {
    for (const cmd of await commandsForInputs()) {
        const { root, manifest, write } = inspectionProject("feature");
        commandResult(cmd, root, "check", 0);
        commandResult(cmd, root, "check", 0);
        assert.equal(existsSync(join(root, "out")), false);
        write("Cargo.toml", manifest.replace('path="math"', 'path="math",features=["changed"]'));
        for (const action of ["check", "build"]) {
            const output = commandResult(cmd, root, action, 1);
            assert.match(output, /src\/main\.ts:1:10 LINK03 "twice"/);
            assert.equal(existsSync(join(root, "out")), false);
        }
    }
});

test("an unsafe Rust import keeps its thread premise and a written declaration keeps its thread fact", async () => {
    for (const cmd of await commandsForInputs()) {
        const { root, write } = inspectionProject("thread");
        const source = "/// # Safety\n/// Call on the main thread.\npub unsafe fn restricted() {}";
        write("math/src/lib.rs", "pub fn twice(n:i32)->i32 { n*2 }\n" + source);
        commandResult(cmd, root, "check", 0);
        function call(path) {
            write(
                "src/main.ts",
                'import { unsafe } from "lang:unsafe"; import { restricted } from "' +
                    path +
                    '"; export function main(): void { unsafe(() => restricted()); }',
            );
        }
        call("calc");
        commandResult(cmd, root, "build", 0);
        assert.match(readFileSync(join(root, "out/rust/main.rs"), "utf8"), /mod ts0_native_external_/);
        write("src/main.ts", 'import { restricted } from "calc"; export function main(): void { restricted(); }');
        assert.match(commandResult(cmd, root, "check", 1), /Call on the main thread/);
        function transfer(body, path = "calc") {
            write(
                "src/main.ts",
                'import { drop } from "lang:classes"; import { Send } from "lang:capabilities"; import { move } from "lang:ownership"; import { unsafe } from "lang:unsafe"; import { twice } from "calc"; import { restricted } from "' +
                    path +
                    '";' +
                    "class Work { @drop end(this: mut<Work>): void { " +
                    body +
                    " } }" +
                    "function send<T extends Send>(job: owned<T>): T { return move(job); }" +
                    "export function main(): void { const job = send<Work>(new Work()); }",
            );
        }
        transfer("twice(2);");
        commandResult(cmd, root, "check", 0);
        transfer("unsafe(() => restricted());");
        commandResult(cmd, root, "check", 0);

        call("./local");
        write(
            "src/local.ts",
            `import { attr, native } from "lang:attributes";
import { restricted as nativeRestricted } from "./local.rs";
attr(native({ binds: nativeRestricted, fails: false, thread: "program", requires: { text: "Call on the main thread." } }));
export declare function restricted(): void;`,
        );
        write("src/local.rs", source);
        commandResult(cmd, root, "build", 0);
        assert.match(readFileSync(join(root, "out/rust/main.rs"), "utf8"), /mod ts0_native_external_/);
        transfer("unsafe(() => restricted());", "./local");
        assert.match(commandResult(cmd, root, "check", 1), /SEND01/);
    }
});

test("a retained native callback carries an explicit static bound at its own position", async () => {
    for (const command of await commandsForInputs()) {
        const { root, write } = inspectionProject("callback");
        write("node_modules/@tsonic/rust/runtime/src/lib.rs", "pub struct Failure;");
        write(
            "src/local.ts",
            `import { attr, native } from "lang:attributes";
import { keep as nativeKeep } from "./local.rs";
attr(native({ binds: nativeKeep, thread: "program", requires: "nothing", fails: false }),
    { f: native({ keeps: true, calls: ["later"], accepts: "native" }) });
export declare function keep(n: int32, f: owned<() => int32>): void;`,
        );
        write(
            "src/main.ts",
            'import { keep } from "./local"; export function main(): void { keep(1, (): int32 => 42); }',
        );
        for (const named of [false, true]) {
            const bound = "FnOnce() -> Result<i32, Failure>";
            function provider(lifetime) {
                const signature = named
                    ? "keep<F>(n:i32, f:F) where F: " + bound + lifetime
                    : "keep(n:i32, f:impl " + bound + lifetime + ")";
                write("src/local.rs", "use tsonic_runtime::Failure; pub fn " + signature + " { drop((n,f)); }");
            }
            provider("");
            const problem = commandResult(command, root, "check", 1);
            assert.match(problem, /RUST_LINK.*'static/);
            provider(" + 'static");
            commandResult(command, root, "build", 0);
            assert.match(readFileSync(join(root, "out/rust/main.rs"), "utf8"), /Held::new/);
        }
    }
});

function importForInspection(native) {
    const { root, write } = inspectionProject("tools");
    if (native) {
        write("src/main.ts", 'import { twice } from "./two"; export function main(): void { const n = twice(2); }');
        write(
            "src/two.ts",
            `import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }));
export declare function twice(value: int32): int32;`,
        );
        write("src/two.rs", "pub fn twice(value: i32) -> i32 { value * 2 }");
    }
    return root;
}

test("inspection checks the active compiler and locates a missing tool before reading a crate", async () => {
    for (const cmd of await commandsForInputs()) {
        for (const native of [false, true]) {
            const root = importForInspection(native);
            const old = join(root, "old rustc");
            writeFileSync(old, '#!/bin/sh\necho "rustc 1.97.0 (test)"\n', { mode: 0o755 });
            for (const [env, reason] of [
                [{ ...withoutTools, RUSTC: "" }, /rustc.*1\.98\.1/],
                [{ ...process.env, RUSTC: old }, /rustc.*1\.97\.0.*1\.98\.1/],
            ]) {
                for (const action of ["check", "build"]) {
                    const text = commandResult(cmd, root, action, 1, env);
                    assert.match(text, /tsonic\.json RUST_VERSION/);
                    assert.match(text, reason);
                    assert.equal(text.match(/RUST_VERSION/g)?.length, 1);
                    assert.doesNotMatch(text, /cargo fetch|RUST_LINK/);
                    assert.equal(existsSync(join(root, "out")), false);
                }
            }
        }
    }
});

test("a missing documentation tool or Cargo names that tool", async () => {
    for (const cmd of await commandsForInputs()) {
        const root = importForInspection(false);
        const rustc = execFileSync("sh", ["-c", "command -v rustc"], { encoding: "utf8" }).trim();
        await symlink(rustc, join(root, "rustc"));
        const env = { ...process.env, PATH: root, RUSTC: "" };
        for (const tool of ["cargo", "rustdoc"]) {
            for (const action of ["check", "build"]) {
                const result = commandResult(cmd, root, action, 1, env);
                assert.match(result, /tsonic\.json RUST_VERSION/);
                assert.equal(result.match(/RUST_VERSION/g)?.length, 1);
                assert.ok(result.includes(tool), result);
                assert.match(result, /rustup toolchain install 1\.98\.1/);
                assert.doesNotMatch(result, /cargo fetch/);
            }
            if (tool === "cargo") {
                const cargo = execFileSync("sh", ["-c", "command -v cargo"], { encoding: "utf8" }).trim();
                await symlink(cargo, join(root, "cargo"));
            }
        }
    }
});

test("a source library needs the Rust tools but only needs a manifest for a crate request", async () => {
    for (const cmd of await commandsForInputs()) {
        const root = temporaryDirectory("rust library ");
        setupText(commandResult(cmd, root, ["new", "--library", "tools"], 0, withoutTools));
        assert.deepEqual(JSON.parse(readFileSync(join(root, "tsonic.json"), "utf8")), {
            name: "tools",
            targets: ["rust"],
            ...common,
        });
        writeFileSync(join(root, "tsonic.json"), JSON.stringify({ name: "tools", targets: ["rust"] }));
        const source = join(root, "src/index.ts");
        assert.equal(readFileSync(source, "utf8"), "");
        writeFileSync(source, "export function two(): int32 { return 2; }");
        supplyRuntime(root);
        commandResult(cmd, root, "check", 0);
        assert.match(commandResult(cmd, root, "build", 2), /nothing to build/);
        writeFileSync(source, 'import { twice } from "calc"; export function four(): int32 { return twice(2); }');
        missingCargo(cmd, root);
        assert.equal(existsSync(join(root, "out")), false);
        assert.equal(existsSync(join(root, "target")), false);
    }
});

function missingCargo(cmd, root) {
    const message = commandResult(cmd, root, "check", 1);
    assert.match(message, /tsonic\.json RUST_VERSION .*Cargo\.toml/);
    assert.equal(message.match(/RUST_VERSION/g)?.length, 1);
    assert.match(message, /cargo init --bin --name app .*cargo init --lib/);
    assert.equal(message.split("https://tsonic.org/handbook/rust/build/").length, 2);
}

test("both kinds of output validate Cargo even with no native imports", async () => {
    for (const cmd of await commandsForInputs()) {
        const root = temporaryDirectory("rust output ");
        commandResult(cmd, root, "new", 0, withoutTools);
        writeFileSync(join(root, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
        supplyRuntime(root);
        missingCargo(cmd, root);
        const exports = { "src/main.ts": ["main"] };
        writeFileSync(join(root, "tsonic.json"), JSON.stringify({ targets: { rust: { exports } } }));
        missingCargo(cmd, root);
    }
});

test("standard rename resolves two path inputs, replacement and a missing source", async () => {
    for (const command of await commandsForInputs()) {
        const root = temporaryDirectory("rust rename ");
        const runtime = "node_modules/@tsonic/rust/runtime";
        supplyRuntime(root);
        mkdirSync(join(root, "src"));
        writeFileSync(join(root, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
        writeFileSync(
            join(root, "Cargo.toml"),
            `[package]
name="rename_case"
version="0.1.0"
edition="2024"
[[bin]]
name="rename_case"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="${runtime}"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
`,
        );
        writeFileSync(
            join(root, "src/main.ts"),
            `
import { rename } from "std::fs";
export function main(): void {
    rename("from-ü", "to-猫");
    try { rename("from-ü", "to-猫"); } catch (e) {
        if (e.message === "") { throw new Error("missing error text"); }
        return;
    }
    throw new Error("missing source accepted");
}`,
        );
        writeFileSync(join(root, "from-ü"), "before");
        writeFileSync(join(root, "to-猫"), "replaced");
        execFileSync("cargo", ["generate-lockfile", "--offline"], { cwd: root });
        commandResult(command, root, "build", 0);
        const source = readFileSync(join(root, "out/rust/main.rs"), "utf8");
        assert.match(source, /std::fs::rename\(.*\.as_str\(\).*\.as_str\(\)/);
        execFileSync("cargo", ["run", "--quiet", "--offline", "--locked"], { cwd: root });
        assert.equal(existsSync(join(root, "from-ü")), false);
        assert.equal(readFileSync(join(root, "to-猫"), "utf8"), "before");
    }
});

test("the host returns the locked checksum and candidate paths for the exact Cargo record with either line ending", () => {
    const home = temporaryDirectory("rust registry ");
    const dir = join(home, "registry/cache/index");
    mkdirSync(dir, { recursive: true });
    const file = join(dir, "sample-1.0.0.crate");
    writeFileSync(file, "contents");
    const checksum = createHash("sha256").update("contents").digest("hex");
    const pkg = { name: "sample", version: "1.0.0", source: "registry+https://example.org/index" };
    const record = `version = 4

[[package]]
name = "sample"
version = "1.0.0"
source = "${pkg.source}"
checksum = "${checksum}"
`;
    for (const lock of [record, record.replaceAll("\n", "\r\n")]) {
        assert.equal(archive(pkg, lock, [home]).checksum, checksum);
        assert.throws(() => archive(pkg, lock.replace("sample", "different"), [home]), /No cached archive/);
        assert.throws(() => archive(pkg, lock.replace("1.0.0", "1.0.1"), [home]), /No cached archive/);
        assert.throws(() => archive(pkg, lock.replace("example.org", "elsewhere.org"), [home]), /No cached archive/);
    }
    writeFileSync(file, "different bytes");
    assert.deepEqual(archive(pkg, record, [home]), { files: [file], checksum });
    assert.throws(() => archive(pkg, record.replace(checksum, "invalid"), [home]), /No cached archive/);
});
