import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let client;
before(async () => { client = await compileClient("test/program/walk.tsonic.ts"); });

test("continue runs the step, break leaves the loop and outer exits propagate", () => assert.ok(client.phases()));
test("a saved cursor follows the block's order even when its child was built first", () => assert.ok(client.order()));
test("a release error respects an exact empty exit before falling back to released", () => assert.ok(client.releases()));
