import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/types/generic-terms.tsonic.ts");
});

test("the second and third back edges keep the same subject and two alternatives", () => {
    assert.equal(client.loopAlternatives(), true);
});
test("a scope inherits and coalesces facts without changing a sibling", () => {
    assert.equal(client.scopes(), true);
});
test("an outer or global region must be sealed before an inner view can inherit it", () => {
    assert.throws(() => client.unsealed(true), /Unsealed parent type evidence/);
    assert.throws(() => client.unsealed(false), /Unsealed parent type evidence/);
});
test("Result<_, E> specializes E in two instances of Result", () => {
    assert.equal(client.sameOwner(false), true);
});
test("Pair<_, A> cannot capture A from the surrounding Pair", () => {
    assert.equal(client.sameOwner(true), true);
});
test("entering and opening a nested binder shifts only free references", () => {
    assert.equal(client.shifted(), true);
});
test("one term supplied at two depths has distinct images in a single projection", () => {
    assert.equal(client.twoDepths(), true);
});
test("a closed Pair<_, int32> template still requires opening", () => {
    assert.equal(client.closedTemplate(), true);
});
test("a char contains one Unicode scalar regardless of its code unit width", () => {
    assert.equal(client.characters(), true);
});
test("alternative paths keep common conditions, simultaneous paths combine them and a killed path loses them", () => {
    assert.equal(client.joinedEvidence(), true);
});
test("a trial on the same syntax cannot replace the pending term of its caller", () => {
    assert.equal(client.triedRequests(), true);
});
test("the shared capability in two alternatives stays local to the subject", () => {
    assert.equal(client.scopedRights(), true);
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

test("key equations suffice to identify corresponding constructed outputs", () => {
    assert.equal(client.overlap(0), true);
});
test("the output comparison cannot solve one more open input", () => {
    assert.equal(client.overlap(1), true);
});
test("an inconsistent repeated key makes unequal outputs disjoint", () => {
    assert.equal(client.overlap(2), true);
});
