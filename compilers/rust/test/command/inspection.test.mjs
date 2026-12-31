import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import {
    chmodSync,
    cpSync,
    existsSync,
    mkdirSync,
    readdirSync,
    readFileSync,
    rmSync,
    statSync,
    truncateSync,
    writeFileSync,
} from "node:fs";
import { basename, delimiter, dirname, join, relative } from "node:path";
import test from "node:test";
import { execute, executeAsync } from "../support/build.mjs";
import { begin, cargoGraph, documentation } from "../../reader/tool.mjs";
import { commandResult, commandsForInputs, supplyRuntime } from "./cli.mjs";

const tools = ["cargo", "rustc", "rustdoc"];

// An application that reads two modules of one crate and nothing else.
function project(folder) {
    function write(path, text) {
        mkdirSync(join(folder, path, ".."), { recursive: true });
        writeFileSync(join(folder, path), text);
    }
    write("tsonic.json", JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    write(
        "Cargo.toml",
        `[package]
name="app"
version="0.1.0"
edition="2024"
[[bin]]
name="app"
path="out/rust/main.rs"
[dependencies]
tsonic_runtime={path="node_modules/@tsonic/rust/runtime"}
platform_rust={path="node_modules/@tsonic/platform-rust"}
libc="0.2"
calc={path="math"}
`,
    );
    write("math/Cargo.toml", '[package]\nname="calc"\nversion="1.2.3"\nedition="2024"');
    write("math/src/lib.rs", "pub fn twice(n:i32)->i32 {n*2} pub mod more {pub fn inc(n:i32)->i32 {n+1}}");
    write(
        "src/main.ts",
        `import { twice } from "calc";
import { inc } from "calc::more";
export function main(): void {
    if (twice(inc(3)) !== 8) throw new Error("calc");
}
`,
    );
    supplyRuntime(folder, false);
    if (existsSync(library)) {
        cpSync(library, join(store(folder), "rust"), { recursive: true });
    }
    const lock = execute(folder, "cargo", ["generate-lockfile", "--offline"]);
    assert.equal(lock.status, 0, lock.stderr);
    return write;
}

// Programs in front of the tools. They write down each start and then run the tool.
function recorder(folder) {
    const bin = join(folder, "bin");
    const log = join(folder, "starts.txt");
    mkdirSync(bin);
    for (const tool of tools) {
        const file = join(bin, tool);
        writeFileSync(
            file,
            `#!/bin/sh
if [ -z "$INSPECTION_PARENT" ]; then
    package=$(printf '%s' "$*" | sed -n 's/.*--package [^ ]*[/#]\\([a-z_]*\\)[@#][0-9].*/ \\1/p')
    echo "\${PWD##*/}: ${tool} $1$package" >> '${log}'
fi
INSPECTION_PARENT=1 PATH="$INSPECTION_PATH" exec ${tool} "$@"
`,
        );
        chmodSync(file, 0o755);
    }
    const env = { ...process.env, PATH: bin + delimiter + process.env.PATH, INSPECTION_PATH: process.env.PATH };
    delete env.RUSTC;
    return {
        env,
        starts() {
            const rows = existsSync(log) ? readFileSync(log, "utf8").trim().split("\n") : [];
            writeFileSync(log, "");
            return rows.filter(row => row !== "").sort();
        },
    };
}

// Every file below a folder with its contents.
function contents(folder) {
    const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
    const paths = files.map(entry => join(entry.parentPath, entry.name)).sort();
    return paths.map(path => [relative(folder, path), readFileSync(path, "utf8")]);
}

// The entries of the standard library from the first test, which starts without any. The others need not wait for them.
const library = join(temporaryDirectory("rust library "), "rust");

const store = folder => join(folder, "node_modules/.cache/tsonic");

// The one entry of a crate.
function entryOf(folder, name) {
    const place = join(store(folder), "rust", name);
    const files = readdirSync(place, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile());
    assert.equal(files.length, 1, "entries of " + name);
    return join(files[0].parentPath, files[0].name);
}

const inspected = rows =>
    [...new Set(rows.filter(row => row.includes("cargo rustdoc")))].map(row => row.split(" ").at(-1));

function leftovers(folder) {
    const read = join(folder, "target/tsonic/read");
    const names = existsSync(read) ? readdirSync(read, { recursive: true }) : [];
    const works = names.filter(name => /(^|\/)inspection-[^/]*$/.test(name));
    const kept = existsSync(store(folder)) ? readdirSync(store(folder), { recursive: true }) : [];
    return works.concat(kept.filter(name => /(^|\/)new-[^/]*$/.test(name)));
}

test("two modules of one crate need one inspection, and the next command needs none", async () => {
    for (const command of await commandsForInputs()) {
        const folder = temporaryDirectory("rust inspection ");
        const app = join(folder, "app");
        project(app);
        const { env, starts } = recorder(folder);
        commandResult(command, app, "build", 0, env);
        assert.deepEqual(starts(), [
            "app: cargo -vV",
            "app: cargo metadata",
            "app: cargo metadata",
            "app: cargo rustdoc calc",
            "app: cargo rustdoc calc",
            "app: cargo rustdoc libc",
            "app: cargo rustdoc libc",
            "app: cargo rustdoc platform_rust",
            "app: cargo rustdoc platform_rust",
            "app: cargo rustdoc tsonic_runtime",
            "app: cargo rustdoc tsonic_runtime",
            "app: cargo tree app",
            "app: rustc -vV",
            "app: rustdoc -vV",
            // An installed package can select a toolchain of its own, so its folder has its own answers.
            "platform-rust: cargo -vV",
            "platform-rust: rustc --print",
            "platform-rust: rustc -vV",
            "platform-rust: rustdoc -vV",
            "runtime: cargo metadata",
        ]);
        assert.deepEqual(leftovers(app), []);
        const first = contents(join(app, "out"));
        for (const name of ["alloc", "core", "std"]) {
            cpSync(join(store(app), "rust", name), join(library, name), { recursive: true });
        }
        commandResult(command, app, "build", 0, env);
        assert.deepEqual(inspected(starts()), []);
        assert.deepEqual(contents(join(app, "out")), first);
        // Any part of the store can be deleted at any time.
        rmSync(join(store(app), "rust/calc"), { recursive: true });
        commandResult(command, app, "build", 0, env);
        assert.deepEqual(inspected(starts()), ["calc"]);
        assert.deepEqual(contents(join(app, "out")), first);
    }
});

// Use an independent registry. Leave the extracted crate and its Cargo marker
// intact so the reader must validate the archive even on a Cargo cache hit.
function damagedArchive(folder, home) {
    const metadata = execute(folder, "cargo", ["metadata", "--format-version", "1", "--locked", "--offline"]);
    assert.equal(metadata.status, 0, metadata.stderr);
    const pkg = JSON.parse(metadata.stdout).packages.find(p => p.name === "libc");
    const source = dirname(pkg.manifest_path);
    const index = basename(dirname(source));
    const registry = join(source, "../../..");
    const copy = path => cpSync(join(registry, path), join(home, "registry", path), { recursive: true });
    copy(join("index", index, "config.json"));
    copy(join("index", index, ".cache/li/bc/libc"));
    copy(join("src", index, basename(source)));
    const cache = join(home, "registry/cache", index);
    mkdirSync(cache, { recursive: true });
    const name = "libc-" + pkg.version + ".crate";
    writeFileSync(join(cache, name), "damaged");
    return name;
}

test("a cached registry archive must match the locked checksum even after extraction", async () => {
    for (const command of await commandsForInputs()) {
        const root = temporaryDirectory("rust registry ");
        const app = join(root, "app");
        project(app);
        const home = join(root, "cargo-home");
        const name = damagedArchive(app, home);
        const output = commandResult(command, app, "check", 1, { ...process.env, CARGO_HOME: home });
        assert.ok(output.includes("No cached archive matches Cargo.lock for " + name), output);
        assert.deepEqual(leftovers(app), []);
    }
});

test("a failed inspection leaves no folder behind", async () => {
    for (const command of await commandsForInputs()) {
        const folder = temporaryDirectory("rust failed inspection ");
        const write = project(folder);
        write("math/src/lib.rs", "pub fn twice(n: i32) -> i32 { n * 2 } pub mod more; fn");
        assert.match(commandResult(command, folder, "check", 1), /RUST_LINK/);
        assert.deepEqual(leftovers(folder), []);
    }
});

test("a manifest that changes after the graph was read stops the inspection", () => {
    const folder = temporaryDirectory("rust changed graph ");
    const write = project(folder);
    begin();
    assert.equal(cargoGraph(folder)[0], "");
    const manifest = readFileSync(join(folder, "math/Cargo.toml"), "utf8");
    write("math/Cargo.toml", manifest + '\n[features]\ndefault=["more"]\nmore=[]\n');
    assert.match(
        documentation(folder, "calc", folder, [])[0],
        /^Dependency inputs changed during documentation inspection/,
    );
    begin();
    assert.equal(documentation(folder, "calc", folder, [])[0], "");
});

// Builds a project once, so that each case starts with a full store.
async function stored(name, change, check) {
    for (const command of await commandsForInputs()) {
        const folder = temporaryDirectory(name);
        const app = join(folder, "app");
        const write = project(app);
        change(write, app);
        const { env, starts } = recorder(folder);
        commandResult(command, app, "check", 0, env);
        starts();
        const build = more => {
            commandResult(command, app, "check", 0, { ...env, ...more });
            return inspected(starts());
        };
        assert.deepEqual(build(), [], "unchanged");
        check(build, write, app);
        assert.deepEqual(build(), [], "after the last change");
        assert.deepEqual(leftovers(app), []);
    }
}

test("a changed source is inspected again, a source with a new time is not", () =>
    stored(
        "rust store source ",
        () => {},
        (build, write, app) => {
            const file = join(app, "math/src/lib.rs");
            const text = readFileSync(file, "utf8");
            write("math/src/lib.rs", text);
            assert.deepEqual(build(), []);
            write("math/src/lib.rs", text + "pub fn more_of_it() {}");
            assert.deepEqual(build(), ["calc"]);
        },
    ));

test("a build script that declares nothing depends on every file of its package", () =>
    stored(
        "rust store script ",
        write => {
            write("math/build.rs", "fn main() {}");
            write("math/notes/first.txt", "1");
            write("math/sample/b", "abc");
            write("math/sample/a", "");
        },
        (build, write, app) => {
            const entry = readFileSync(entryOf(app, "calc"), "utf8");
            // SHA-256 of "abc" and of the directory listing a, zero byte, b.
            assert.ok(entry.includes("file\tba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad\t"));
            assert.ok(entry.includes("file\t59b271ae1bbcb1d31d41929817f4b16fb439eb4f31520b5ad1d5ce98920a7138\t"));
            write("math/notes/first.txt", "2");
            assert.deepEqual(build(), ["calc"]);
            write("math/notes/second.txt", "1");
            assert.deepEqual(build(), ["calc"]);
        },
    ));

test("a build script that names a file or a variable depends on these alone", () =>
    stored(
        "rust store named ",
        write => {
            write(
                "math/build.rs",
                'fn main() { println!("cargo::rerun-if-changed=later.txt"); println!("cargo:rerun-if-env-changed=CALC_MODE"); }',
            );
            write("math/notes/first.txt", "1");
        },
        (build, write, app) => {
            write("math/notes/first.txt", "2");
            assert.deepEqual(build(), []);
            // Cargo compiles the script again if its own source changes.
            write("math/build.rs", readFileSync(join(app, "math/build.rs"), "utf8") + "// changed");
            assert.deepEqual(build(), ["calc"]);
            // The file was absent when the entry was made.
            write("math/later.txt", "");
            assert.deepEqual(build(), ["calc"]);
            assert.deepEqual(build({ CALC_MODE: "fast" }), ["calc"]);
            assert.deepEqual(build({ CALC_MODE: "fast" }), []);
            assert.deepEqual(build(), ["calc"]);
        },
    ));

test("a variable and a file that the source reads while it is compiled are inputs", () =>
    stored(
        "rust store include ",
        write => {
            const more =
                'pub const MODE: Option<&str> = option_env!("CALC_MODE"); pub const NOTE: &str = include_str!("note.txt");';
            write(
                "math/src/lib.rs",
                "pub fn twice(n:i32)->i32 {n*2} pub mod more {pub fn inc(n:i32)->i32 {n+1}} " + more,
            );
            write("math/src/note.txt", "1");
        },
        (build, write) => {
            write("math/src/note.txt", "2");
            assert.deepEqual(build(), ["calc"]);
            assert.deepEqual(build({ CALC_MODE: "fast" }), ["calc"]);
            assert.deepEqual(build(), ["calc"]);
        },
    ));

test("a damaged entry, a cut entry and an entry of another format are replaced", () =>
    stored(
        "rust store damaged ",
        () => {},
        (build, write, app) => {
            const file = entryOf(app, "calc");
            const whole = readFileSync(file);
            const damaged = Buffer.from(whole);
            damaged[damaged.length - 1] ^= 1;
            const other = Buffer.from(
                whole.toString("latin1").replace("tsonic inspection 1", "tsonic inspection 0"),
                "latin1",
            );
            for (const bytes of [damaged, other, Buffer.alloc(0)]) {
                writeFileSync(file, bytes);
                assert.deepEqual(build(), ["calc"]);
                assert.deepEqual(readFileSync(file).subarray(-64), whole.subarray(-64));
            }
            truncateSync(file, statSync(file).size - 10);
            assert.deepEqual(build(), ["calc"]);
        },
    ));

test("a changed feature, a changed setting of Cargo and a new version of the crate replace its entry", () =>
    stored(
        "rust store graph ",
        write =>
            write("math/Cargo.toml", '[package]\nname="calc"\nversion="1.2.3"\nedition="2024"\n[features]\nextra=[]\n'),
        (build, write, app) => {
            const manifest = readFileSync(join(app, "Cargo.toml"), "utf8");
            write("Cargo.toml", manifest.replace('calc={path="math"}', 'calc={path="math",features=["extra"]}'));
            assert.deepEqual(build(), ["calc"]);
            write(".cargo/config.toml", '[build]\nrustdocflags=["--cfg","other"]\n');
            assert.ok(build().includes("calc"));
            const math = readFileSync(join(app, "math/Cargo.toml"), "utf8");
            write("math/Cargo.toml", math.replace("1.2.3", "1.3.0"));
            const lock = execute(app, "cargo", ["update", "--offline", "calc"]);
            assert.equal(lock.status, 0, lock.stderr);
            assert.deepEqual(build(), ["calc"]);
            // The older version is not in use any more.
            assert.match(relative(app, entryOf(app, "calc")), /calc\/1\.3\.0\//);
        },
    ));

test("two commands at once give the same output and whole entries", async () => {
    for (const [tool, ...args] of await commandsForInputs()) {
        const folder = temporaryDirectory("rust store together ");
        const app = join(folder, "app");
        project(app);
        // The second project uses the installation above it, so both write into one store.
        const inner = join(app, "inner");
        for (const path of ["src", "math", "Cargo.toml", "Cargo.lock", "tsonic.json", "package.json"]) {
            cpSync(join(app, path), join(inner, path), { recursive: true });
        }
        const manifest = readFileSync(join(app, "Cargo.toml"), "utf8").replaceAll("node_modules/", "../node_modules/");
        writeFileSync(join(inner, "Cargo.toml"), manifest);
        const { env, starts } = recorder(folder);
        // The variables of Cargo are inputs, so both ways to run the command have the same ones.
        const { CARGO_BUILD_JOBS, CARGO_TARGET_DIR } = env;
        const own = { ...env, CARGO_BUILD_JOBS, CARGO_TARGET_DIR };
        const runs = await Promise.all([app, inner].map(place => executeAsync(place, tool, [...args, "build"], own)));
        for (const run of runs) {
            assert.equal(run.status, 0, run.stdout + run.stderr);
        }
        assert.ok(existsSync(store(app)));
        assert.equal(existsSync(join(inner, "node_modules")), false);
        assert.deepEqual(leftovers(app), []);
        starts();
        for (const place of [app, inner]) {
            commandResult([tool, ...args], place, "check", 0, env);
            assert.deepEqual(inspected(starts()), []);
        }
    }
});
