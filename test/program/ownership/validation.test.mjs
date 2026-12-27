import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/ownership/mutations.tsonic.ts");
});

// The jump is the only child of the loop body. Its step is empty. The
// following return belongs to the root, outside the loop's dynamic extent.
test("P5 checks the written tree, including unreachable rows and the active loop stack", () => {
    for (const good of ["break", "continue", "nested", "empty"]) {
        assert.equal(client.loopTree(good), true, good);
    }
    for (const bad of ["duplicate", "cycle", "orphan", "foreign child", "inactive break",
        "inactive continue", "wrong mark", "same mark", "root reused", "foreign scope"]) {
        assert.equal(client.loopTree(bad), false, bad);
    }
});

test("P1 checks the body domains before reading a row, even in a dead block", () => {
    assert.equal(client.localRows("intact"), true);
    for (const bad of ["slot", "step", "owner scope", "argument index", "capture index", "absent input"]) {
        assert.equal(client.localRows(bad), false, bad);
    }
});
