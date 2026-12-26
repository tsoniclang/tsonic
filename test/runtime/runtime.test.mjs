import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { application, build } from "../support/build.mjs";

test("runtime unit tests", () => {
    const result = spawnSync("cargo", ["test", "--offline", "--jobs", "2", "--manifest-path", "runtime/Cargo.toml", "--", "--test-threads=1"],
        { encoding: "utf8", env: { ...process.env, CARGO_TARGET_DIR: ".temp/runtime" } });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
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
    const result = spawnSync(executable, [], { input, encoding: "utf8" });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
});
