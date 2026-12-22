import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

function client(name, ...args) {
    const path = fileURLToPath(new URL(name, import.meta.url));
    const result = spawnSync(process.execPath, ["--experimental-vm-modules", path, ...args], {
        encoding: "utf8", timeout: 30000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
}

test("A05 checks and reads a project with only the public host and ordinary language globals", () => {
    assert.deepEqual(client("pure-client.mjs"), ["main", "Int32", 42]);
});

test("C07 every budget has the same first unpaid request across fresh clients and read orders", t => {
    const first = client("limit-client.mjs", "forward");
    const second = client("limit-client.mjs", "reverse");
    assert.deepEqual(first, second);
    assert.equal(first.length, 10);
    t.diagnostic(JSON.stringify(first));
});
