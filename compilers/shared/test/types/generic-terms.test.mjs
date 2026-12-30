import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/types/generic-terms.tsonic.ts");
});

test("a scope inherits and coalesces facts without changing a sibling", () => {
    assert.equal(client.scopes(), true);
});
test("conditions retain their role when equality substitutes an interface", () => {
    assert.equal(client.equality(), true);
});
test("a partial constructor fills its remaining position and retains the fixed argument", () => {
    assert.equal(client.partial(), true);
});
test("a nested constructor closes over the outer argument and retains its own binder", () => {
    assert.equal(client.nested(), true);
});
test("typed static values and operations have canonical keys independent of requests", () => {
    assert.equal(client.terms(), true);
});
test("matching repeated positions distinguishes a solution, stable apartness and uncertainty", () => {
    assert.equal(client.matches(), true);
});
test("the union complement can be a stored union or never and requires every fixed arm", () => {
    assert.equal(client.residual(), true);
});
