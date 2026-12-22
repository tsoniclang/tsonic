import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "./build.mjs";

test("instance identity includes the owner, declaration and ordered arguments independent of storage offset", async () => {
    const client = await compileClient("test/program/instances.tsonic.ts");
    assert.equal(client.identities(), true);
});
