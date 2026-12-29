import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/walk.tsonic.ts");
});

test("continue runs the step, break leaves the loop and outer exits propagate", () => assert.ok(client.phases()));
test("a saved cursor follows the block's order even when its child was built first", () => assert.ok(client.order()));
test("a failing end keeps its empty interval apart from the original return", () => assert.ok(client.releases()));
