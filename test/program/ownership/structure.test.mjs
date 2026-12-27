import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/ownership/structure.tsonic.ts"); });

test("only a hook or a native mark activates the ticket and only the hook can fail", () => {
    assert.equal(api.ticketEnd(false), "inactive");
    assert.equal(api.ticketEnd(true), "throws");
});

test("plans alone do not require work and native storage propagates only through ownership", () => {
    assert.equal(api.nativeEnds(), true);
});

test("the erased task policy permits failure while closing the imported tick cannot fail", () => {
    assert.equal(api.taskClose(), true);
});

test("a recursive list propagates storage to its owner without querying an unused layout", () => {
    assert.equal(api.recursiveStorage(), true);
});

test("an uncomputed type cannot supply an empty loan count or an empty layout", () => {
    assert.throws(() => api.uncomputedLoans(false), /loans of this type have not been computed/);
    assert.throws(() => api.uncomputedLoans(true), /Type has no loan positions/);
});

test("only a selected external carrying Shared exposes the payload, including its fields", () => {
    assert.equal(api.crosses(false), false);
    assert.equal(api.crosses(true), true);
});
