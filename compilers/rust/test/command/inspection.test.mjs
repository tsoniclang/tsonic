import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import test from "node:test";
import { execute } from "../support/build.mjs";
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
    supplyRuntime(folder);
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

function leftovers(folder) {
    const read = join(folder, "target/tsonic/read");
    const names = existsSync(read) ? readdirSync(read, { recursive: true }) : [];
    return names.filter(name => /(^|\/)(inspection|rustdoc|probe)-[^/]*$/.test(name));
}

test("two modules of one crate need one inspection and each question to the tools once", async () => {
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
            "app: cargo rustdoc libc",
            "app: cargo rustdoc platform_rust",
            "app: cargo rustdoc tsonic_runtime",
            "app: rustc -vV",
            "app: rustdoc -vV",
            // An installed package can select a toolchain of its own, so its folder has its own answers.
            "platform-rust: cargo -vV",
            "platform-rust: rustc --print",
            "platform-rust: rustc -vV",
            "runtime: cargo metadata",
        ]);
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
        documentation(folder, "calc", folder)[0],
        /^Dependency inputs changed during documentation inspection/,
    );
    begin();
    assert.equal(documentation(folder, "calc", folder)[0], "");
});
