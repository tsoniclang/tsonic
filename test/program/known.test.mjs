import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/known.tsonic.ts"); });

test("an immutable comparison keeps its truth value across a read and negation", () => {
    assert.equal(client.lessThan(), false);
});
test("a short circuit can establish truth without knowing its second operand", () => {
    assert.equal(client.either(true), true);
    assert.equal(client.either(false), null);
});
test("a fault supplies no proof of a scalar value", () => {
    assert.ok(client.canDivideBy(3));
    assert.ok(!client.canDivideBy(0));
});
