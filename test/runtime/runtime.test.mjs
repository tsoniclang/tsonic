import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

test("runtime unit tests", () => {
    const result = spawnSync("cargo", ["test", "--offline", "--jobs", "2", "--manifest-path", "src/runtime/Cargo.toml", "--", "--test-threads=1"],
        { encoding: "utf8", env: { ...process.env, CARGO_TARGET_DIR: ".temp/runtime" } });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
});
