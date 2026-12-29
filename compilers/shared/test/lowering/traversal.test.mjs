import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";
let client;
before(async () => {
    client = await compileClient("test/lowering/traversal.tsonic.ts");
});
test("sum keeps an index-free traversal, positive test, ordered update and return", () => {
    assert.equal(client.example(false), true);
});
test("longest keeps both decisions of the short circuit and the conditional store", () => {
    assert.equal(client.example(true), true);
});
test("grouped labels keep the shared default, zero fill and private quotation", () => {
    assert.equal(client.grouped(false), true);
});
test("a written false constant in this group is reused for switch specialization", () => {
    assert.equal(client.grouped(true), true);
});
test("spreads preserve surviving fields and capacity, and decisions, checks, exits and waits share their proof points", () => {
    assert.equal(client.producers(), true);
});
