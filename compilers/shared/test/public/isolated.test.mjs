import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

test("a project is checked with only the package and the globals of the language", () => {
    const client = fileURLToPath(new URL("isolated.mjs", import.meta.url));
    const { error, status, stdout, stderr } = spawnSync(process.execPath, ["--experimental-vm-modules", client], {
        encoding: "utf8",
        timeout: 30_000,
    });
    assert.ifError(error);
    assert.equal(status, 0, stdout + stderr);
    assert.deepEqual(JSON.parse(stdout), [["run"], ["BODY02"]]);
});
