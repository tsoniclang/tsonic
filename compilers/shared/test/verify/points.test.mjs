import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let points;
before(async () => {
    points = await compileClient("test/verify/points.tsonic.ts");
});

test("equal arguments have distinct uses at the call, with handoff before invocation", () => {
    assert.equal(points.checked(0), true);
});
test("the same expression cannot supply two operand roles", () => {
    assert.equal(points.checked(1), false);
});
test("a foreign child at the same position is refused before indexing", () => {
    assert.equal(points.checked(2), false);
});
test("a different literal in the proof is refused", () => {
    assert.equal(points.checked(3), false);
});
test("proof-only work cannot implement a call", () => {
    assert.equal(points.checked(4), false);
});
test("a detached statement is refused even when all its operands are rooted", () => {
    assert.equal(points.checked(5), false);
});
test("an empty sequence still owns two different boundaries", () => {
    assert.equal(points.empty(false), true);
    assert.equal(points.empty(true), false);
});
