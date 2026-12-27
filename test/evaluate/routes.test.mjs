import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let api;
before(async () => {
    api = await compileClient("test/evaluate/client/routes.tsonic.ts");
});

test("Ticket reaches its first external call through verified control", () => assert.equal(api.ticketGuard(), true));
test("failed replacement still installs the new owner once", () => assert.equal(api.failedReplacement(), true));
test("a map cursor skips gaps on both sides of entries", () => assert.equal(api.entryGaps(), true));
test("a text cursor advances by whole scalars", () => assert.equal(api.scalarPositions(), true));
test("only insertion accepts the length as an index", () => assert.equal(api.insertion(), true));
