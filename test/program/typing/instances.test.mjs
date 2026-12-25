import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../build.mjs";

test("instance identity includes the owner, declaration and ordered arguments independent of storage offset", async () => {
    const client = await compileClient("test/program/typing/instances.tsonic.ts");
    assert.equal(client.identities(), true);
});

test("a closed body has no open target, neither as the target of a call nor as the function that a value is known to be", async () => {
    const client = await compileClient("test/program/typing/instances.tsonic.ts");
    // An instance, a value, a value that is an instance; `code` as both; `comptime` as both; the member of a bound.
    assert.equal(client.open(), 33311000);
});
