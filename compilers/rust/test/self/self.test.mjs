import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { delimiter, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { writeProgram } from "../command/cli.mjs";
import { version } from "../../reader/tool.mjs";

const runtime = fileURLToPath(new URL("../../runtime/Cargo.toml", import.meta.url));
const bootstrap = process.env.TSONIC_RUST_COMMAND;
const native = process.env.TSONIC_RUST_NATIVE;
const generations = process.env.TSONIC_RUST_GENERATIONS;
const skip = native && bootstrap ? false : "requires native and bootstrap compiler paths";

function run(binary, cwd, command) {
    const [file, ...args] = binary;
    const env = { ...process.env };
    if (file !== process.execPath) {
        env.PATH = join(cwd, "tools");
    }
    const result = spawnSync(file, [...args, command], { cwd, env, encoding: "utf8", timeout: 180000 });
    assert.ifError(result.error);
    assert.equal(result.signal, null, result.stderr);
    return { status: result.status, output: result.stdout, errors: result.stderr };
}

function files(root) {
    const entries = readdirSync(root, { recursive: true, withFileTypes: true });
    return entries
        .filter(e => e.isFile())
        .map(e => join(e.parentPath, e.name).slice(root.length + 1))
        .sort();
}

function equalOutput(first, second) {
    const paths = files(first);
    assert.ok(paths.includes("main.rs"));
    assert.ok(paths.includes("manifest.json"));
    assert.deepEqual(paths, files(second));
    for (const path of paths) {
        const a = readFileSync(join(first, path)),
            b = readFileSync(join(second, path));
        assert.ok(a.equals(b), "Output differs in " + path);
    }
}

function project() {
    const root = temporaryDirectory("rust command π ");
    writeProgram(root, "");
    const tools = join(root, "tools");
    mkdirSync(tools);
    const folders = process.env.PATH.split(delimiter);
    for (const tool of ["cargo", "rustc", "rustdoc", "cc", "ld", "as"]) {
        const file = folders.map(dir => resolve(dir, tool)).find(existsSync);
        assert.ok(file, "Missing build tool " + tool);
        symlinkSync(file, join(tools, tool));
    }
    return root;
}

test("the compiler and runtime have the same version", () => {
    const text = readFileSync(runtime, "utf8");
    assert.equal(/^version = "([^"]+)"/m.exec(text)?.[1], version());
});

test("the native compiler needs no Node and agrees at the nesting limit", { skip }, () => {
    const first = project(),
        second = project();
    for (const depth of [128, 129]) {
        const source =
            "export function main():void{const x:int32=" + "(".repeat(depth) + "1" + ")".repeat(depth) + ";}";
        for (const dir of [first, second]) {
            writeFileSync(join(dir, "src/main.ts"), source);
        }
        for (const command of ["check", "build"]) {
            const expected = run([process.execPath, resolve(bootstrap)], first, command);
            assert.equal(expected.status, depth === 128 ? 0 : 1, expected.errors);
            const actual = run([resolve(native)], second, command);
            assert.deepEqual(actual, expected);
            if (depth === 128 && command === "build") {
                equalOutput(join(first, "out/rust"), join(second, "out/rust"));
            }
        }
    }
});

test(
    "both native generations reproduce the bootstrap files",
    {
        skip: generations ? false : "requires three generation output directories",
    },
    () => {
        const roots = JSON.parse(generations).map(path => resolve(path));
        assert.equal(new Set(roots).size, 3);
        assert.equal(roots.length, 3);
        equalOutput(roots[0], roots[1]);
        equalOutput(roots[1], roots[2]);
    },
);
