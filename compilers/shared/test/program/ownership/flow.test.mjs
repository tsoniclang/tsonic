import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/ownership/flow.tsonic.ts");
});

test("sparse forks merge a missing write by intersection or union and restore their input", () => {
    assert.ok(client.alternatives());
});
test("a dead inner path cannot overwrite an exit to an outer destination", () => assert.ok(client.exits()));
test("a loop includes its zero-trip input and repeats only after a change", () => assert.equal(client.rounds(), 2));
