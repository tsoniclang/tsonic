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
test("two copied values reach read formals through their own loans", () => {
    assert.equal(points.copied(0), true);
});
test("exchanging loans of the same type does not exchange their children", () => {
    assert.equal(points.copied(1), false);
});
test("a loan needs the acquisition phase, and its copy must read the declared place", () => {
    assert.equal(points.copied(2), false);
    assert.equal(points.copied(3), false);
});
test("a pattern consumes the limit, checks the fixed index strictly, and acquires nothing", () => {
    assert.equal(points.pattern(false), true);
    assert.equal(points.pattern(true), false);
});
test("a conditional store writes the observed place on exactly the indicated answer", () => {
    assert.equal(points.conditional(0), true);
    for (let fault = 1; fault <= 4; ++fault) {
        assert.equal(points.conditional(fault), false);
    }
});

test("all incoming writes must install the same joined input before it is lent", () => {
    assert.equal(points.copied(4), true);
    assert.equal(points.copied(5), false);
});

test("indexed access consumes its own selector copy and the result of its implicit length call", () => {
    assert.equal(points.indexed(0), true);
    assert.equal(points.indexed(1), false, "copy of a different binding");
    assert.equal(points.indexed(2), false, "an unrelated limit");
    assert.equal(points.indexed(3), false, "a mutating list operation in place of length");
    assert.equal(points.indexed(4), false, "copy owned by the wrong occurrence");
    assert.equal(points.indexed(5), false, "index at length is outside the list");
});

test("insertion checks exactly the handed-off index and list before taking the element", () => {
    assert.equal(points.inserted(0), true, "index at length is legal for insertion");
    assert.equal(points.inserted(1), false, "another receiver of the same type");
    assert.equal(points.inserted(2), false, "another constant index");
    assert.equal(points.inserted(3), false, "unrelated length result");
    assert.equal(points.inserted(4), false, "exclusive upper bound");
    assert.equal(points.inserted(5), false, "length takes the wrong loan");
    assert.equal(points.inserted(6), false, "mutating operation at the private invoke");
    assert.equal(points.inserted(7), false, "different list type");
    assert.equal(points.inserted(8), true, "saved variable index");
    assert.equal(points.inserted(9), false, "different saved index");
    assert.equal(points.inserted(10), false, "bound evaluated before length");
    assert.equal(points.inserted(11), false, "length at the public invoke");
});

test("a saved decision comes from its own observation and the controlling statement's installation", () => {
    assert.equal(points.decisionInput(0), true);
    assert.equal(points.decisionInput(1), false, "copy from another input");
    assert.equal(points.decisionInput(2), false, "missing installation");
    assert.equal(points.decisionInput(3), false, "installed by a different statement");
});

test("a retained left operand names the result of the copy at its observation", () => {
    assert.equal(points.oldValue(0), true);
    assert.equal(points.oldValue(1), false, "different result binding");
    assert.equal(points.oldValue(2), false, "not the observation");
    assert.equal(points.oldValue(3), false, "use did not read the source");
    assert.equal(points.oldValue(4), false, "source binding instead of the saved value");
});
