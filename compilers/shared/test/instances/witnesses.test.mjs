import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/instances/witnesses.tsonic.ts");
});

test("a contract head and scalar site with the same number retain different suppliers for each signature", () => {
    assert.equal(client.distinct(), true);
});

test("receiver, requirement head and method arguments all participate in a witness lookup", () => {
    assert.equal(client.applications(), true);
});
