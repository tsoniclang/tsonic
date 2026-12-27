import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { application, build, runtime } from "../support/build.mjs";

test("runtime unit tests", () => {
    const model = process.env.TSONIC_RUST_RUNTIME_MIRI;
    const toolchain = process.env.TSONIC_MIRI ?? "nightly-2026-12-26";
    const env = { ...process.env, CARGO_TARGET_DIR: process.env.CARGO_TARGET_DIR ?? ".temp/runtime" };
    if (model) {
        assert.match(toolchain, /^nightly-\d{4}-\d{2}-\d{2}$/);
        assert.ok(["stacked", "tree"].includes(model), model);
        env.MIRIFLAGS = model === "tree" ? "-Zmiri-tree-borrows" : "";
    }
    const command = model ? ["+" + toolchain, "miri", "test", "--lib"] : ["test"];
    const manifest = model ? runtime + "/Cargo.toml" : "runtime/Cargo.toml";
    function run(filter, environment) {
        const result = spawnSync("cargo", [...command, "--offline", "--jobs", "1", "--manifest-path", manifest,
            "--", "--test-threads=1", ...filter], { encoding: "utf8", env: environment, timeout: model ? 1_800_000 : 120_000 });
        assert.ifError(result.error);
        assert.equal(result.status, 0, result.stdout + result.stderr);
        return result.stdout;
    }
    if (!model) return void run([], env);
    // Only the deliberate mem::forget case leaks. Keep leak checks everywhere else.
    const forgotten = "start::tests::forgotten_future_cannot_resume_a_read_or_its_child";
    run(["--skip", forgotten], env);
    assert.match(run(["--exact", forgotten], {
        ...env, MIRIFLAGS: (env.MIRIFLAGS + " -Zmiri-ignore-leaks").trim(),
    }), /1 passed/);
});

// Recreate the R26 distribution deterministically. Its original bit
// stream was not recorded. Node supplies the independent binary64 digits.
function* sample() {
    let state = 0x48eb9c15;
    function next() {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        return state >>> 0;
    }
    const bytes = Buffer.alloc(8);
    for (let i = 0; i < 299948;) {
        bytes.writeUInt32LE(next(), 0);
        let top = next();
        if (i < 200000) top = ((1068 + (top >>> 29)) << 20) | (top & 0xfffff);
        bytes.writeUInt32LE(top, 4);
        const n = bytes.readDoubleLE();
        if (!Number.isFinite(n)) continue;
        yield [bytes.readBigUInt64LE().toString(16), Object.is(n, -0) ? "-0" : String(n)];
        i++;
    }
}

test("R26 distribution agrees with nearest-even binary64 output", () => {
    const text = `
use std::io::{self, BufRead};
fn main() {
    for line in io::stdin().lock().lines() {
        let row = line.unwrap();
        let (hex, expected) = row.split_once(' ').unwrap();
        let n = f64::from_bits(u64::from_str_radix(hex, 16).unwrap());
        assert_eq!(tsonic_runtime::number_text::show(n).as_str(), expected, "{hex}");
    }
}`;
    const root = application({ manifest: { start: true }, files: [{ path: "main.rs", text }] });
    const executable = build(root, false);
    const input = Array.from(sample(), pair => pair.join(" ")).join("\n") + "\n";
    const result = spawnSync(executable, [], { input, encoding: "utf8", timeout: 120_000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
});
