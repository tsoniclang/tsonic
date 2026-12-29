import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/typing/known.tsonic.ts");
});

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

test("static use through a local requires an owner and closed operands even on a skipped arm", () => {
    assert.equal(client.staticChoice(false, false), true);
    assert.equal(client.staticChoice(true, false), false);
    assert.equal(client.staticChoice(false, true), false);
});
