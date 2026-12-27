import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/ownership/mutations.tsonic.ts");
});

// The jump is the only child of the loop body. Its step is empty. The
// following return belongs to the root, outside the loop's dynamic extent.
test("P5 checks the written tree, including unreachable rows and the active loop stack", () => {
    for (const good of ["break", "continue", "nested", "empty"]) {
        assert.equal(client.loopTree(good), true, good);
    }
    for (const bad of ["overrun", "duplicate", "cycle", "orphan", "foreign child", "inactive break",
        "inactive continue", "wrong mark", "same mark", "root reused", "foreign scope"]) {
        assert.equal(client.loopTree(bad), false, bad);
    }
});

test("P1 checks the body domains before reading a row, even in a dead block", () => {
    assert.equal(client.localRows("intact"), true);
    for (const bad of ["input run", "step run", "slot", "step", "owner scope", "argument index", "capture index", "absent input"]) {
        assert.equal(client.localRows(bad), false, bad);
    }
});

test("P1 follows constant values without forbidding shared components or recursive type references", () => {
    for (const good of ["dag", "forward", "sparse", "deep"]) assert.equal(client.constantGraph(good), true, good);
    for (const bad of ["component run", "change run", "self", "cycle", "element cycle", "bad child", "bad change", "repeated position",
        "descending", "open", "missing function"]) assert.equal(client.constantGraph(bad), false, bad);
});

test("P1 checks every applied signature including receiver and result binding", () => {
    assert.equal(client.method("intact"), true);
    for (const bad of ["input run", "wrong owner", "receiver", "input", "mode", "arity", "result", "access", "origins"]) {
        assert.equal(client.method(bad), false, bad);
    }
});

test("P5 accepts constants twice but consumes a taken temporary only once per operation", () => {
    for (const good of ["constants", "different slots", "split", "list", "presence", "required", "optional"]) {
        assert.equal(client.operands(good), true, good);
    }
    for (const bad of ["duplicate", "local", "unknown slot", "unknown constant", "unknown taken", "bad run",
        "missing result", "aliased split", "local split", "missing map", "ambiguous find", "reversed",
        "outside", "aliased output", "missing element", "tail alias"]) {
        assert.equal(client.operands(bad), false, bad);
    }
});

test("P1 requires the strict check of this index even if the operation is acknowledged", () => {
    for (const good of ["below", "acknowledged", "static", "constant"]) assert.equal(client.indexed(good), true, good);
    for (const bad of ["through", "other index", "other constant", "wrong operation", "no check"]) {
        assert.equal(client.indexed(bad), false, bad);
    }
});

test("P6 covers entry and each empty occurrence exactly once, even without any work", () => {
    assert.equal(client.emptyBody("valid"), true);
    for (const bad of ["no entry", "no empty", "duplicate", "duplicate answer", "missing answer",
        "invented proof", "absent proof", "foreign block", "cycle", "no arrival", "bad boundary", "omitted boundary",
        "other scope", "foreign route", "missing spans", "missing replaced"]) {
        assert.equal(client.emptyBody(bad), false, bad);
    }
});

test("P2 and P6 follow the saved installation through a failing old end", () => {
    for (const good of ["valid", "first store"]) assert.equal(client.replacePlan(good), true, good);
    for (const bad of ["missing install", "failure loses value", "install twice", "repeated end", "wrong slot",
        "foreign place", "wrong write", "install fails", "aliased success", "if ready", "wrong flag"]) {
        assert.equal(client.replacePlan(bad), false, bad);
    }
});
