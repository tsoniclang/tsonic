import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/lowering/builder.tsonic.ts");
});

test("nested occurrences close in reference order and retain the test of two empty arms", () => {
    assert.equal(client.ordered(), true);
});
test("statement and expression phases have independent, contiguous ordinals", () => {
    assert.equal(client.ordinals(0), true);
    assert.throws(() => client.ordinals(1), /consecutive/);
    assert.throws(() => client.ordinals(2), /consecutive/);
    assert.throws(() => client.ordinals(3), /Foreign statement/);
});
