import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/ownership/structure.tsonic.ts"); });

test("ending the ticket is active and only the hook variant can fail", () => {
    assert.equal(api.ticketEnd(false), "active");
    assert.equal(api.ticketEnd(true), "throws");
});

test("the erased task policy permits failure while closing the imported tick cannot fail", () => {
    assert.equal(api.taskClose(), true);
});

test("a recursive list propagates storage to its owner without querying an unused layout", () => {
    assert.equal(api.recursiveStorage(), true);
});

test("only a selected external carrying Shared exposes the payload, including its fields", () => {
    assert.equal(api.crosses(false), false);
    assert.equal(api.crosses(true), true);
});
