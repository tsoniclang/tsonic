import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

test("generated copies keep the empty construction, installed fields, call and tested union arms", async () => {
    const client = await compileClient("test/lowering/clones.tsonic.ts");
    assert.equal(client.copyBodies(), true);
});
