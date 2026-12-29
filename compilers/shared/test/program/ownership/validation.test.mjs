import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let client;
before(async () => {
    client = await compileClient("test/program/ownership/mutations.tsonic.ts");
});

// The storage layer refuses foreign identities at the point of indexing.
// An invalid candidate must never return true.
function refused(read, name) {
    let result;
    try {
        result = read();
    } catch (error) {
        assert.match(error.message, /range|bounds|index|position|row|read properties/i, name);
        return;
    }
    assert.equal(result, false, name);
}

// The jump is the only child of the loop body. Its step is empty. The
// following return belongs to the root, outside the loop's dynamic extent.
test("P5 checks the written tree, including unreachable rows and the active loop stack", () => {
    for (const good of ["break", "continue", "nested", "empty"]) {
        assert.equal(client.loopTree(good), true, good);
    }
    for (const bad of [
        "overrun",
        "duplicate",
        "cycle",
        "orphan",
        "foreign child",
        "inactive break",
        "inactive continue",
        "wrong mark",
        "same mark",
        "root reused",
        "foreign scope",
    ]) {
        refused(() => client.loopTree(bad), bad);
    }
});

test("P1 follows constant values without forbidding shared components or recursive type references", () => {
    for (const good of ["dag", "forward", "sparse", "deep"]) {
        assert.equal(client.constantGraph(good), true, good);
    }
    for (const bad of [
        "component run",
        "change run",
        "self",
        "cycle",
        "element cycle",
        "bad child",
        "bad change",
        "repeated position",
        "descending",
    ]) {
        refused(() => client.constantGraph(bad), bad);
    }
});

test("P1 checks every applied signature including receiver and result binding", () => {
    assert.equal(client.method("intact"), true);
    for (const bad of [
        "input run",
        "wrong owner",
        "receiver",
        "input",
        "mode",
        "arity",
        "result",
        "access",
        "origins",
    ]) {
        refused(() => client.method(bad), bad);
    }
});

test("P5 accepts constants twice but consumes a taken temporary only once per operation", () => {
    for (const good of ["constants", "different slots", "split", "list"]) {
        assert.equal(client.operands(good), true, good);
    }
    for (const bad of [
        "duplicate",
        "unknown slot",
        "unknown taken",
        "bad run",
        "aliased split",
        "local split",
        "aliased output",
        "missing element",
        "tail alias",
    ]) {
        refused(() => client.operands(bad), bad);
    }
});

test("P6 covers entry and each empty occurrence exactly once, even without any work", () => {
    assert.equal(client.emptyBody("valid"), true);
    for (const bad of [
        "no entry",
        "no empty",
        "duplicate",
        "duplicate answer",
        "missing answer",
        "no root interval",
        "invented proof",
        "absent proof",
        "foreign block",
        "cycle",
        "no arrival",
        "bad boundary",
        "omitted boundary",
        "other scope",
        "foreign route",
        "missing spans",
        "missing replaced",
    ]) {
        refused(() => client.emptyBody(bad), bad);
    }
});

test("P2 and P6 follow the saved installation through a failing old end", () => {
    for (const good of ["valid", "first store", "outer failure", "same field"]) {
        assert.equal(client.replacePlan(good), true, good);
    }
    for (const bad of [
        "missing install",
        "reinstall on outer failure",
        "failure loses value",
        "install twice",
        "repeated end",
        "wrong slot",
        "foreign place",
        "wrong write",
        "install fails",
        "aliased success",
        "if ready",
        "wrong flag",
        "different field",
        "wrong type",
    ]) {
        refused(() => client.replacePlan(bad), bad);
    }
});

test("P5 and P6 number occurrences in written preorder and distinguish identical empty blocks", () => {
    assert.equal(client.occurrences("if"), true);
    assert.equal(client.occurrences("loop"), true);
    assert.equal(client.occurrences("guard"), true);
});

test("P2 and P6 replay the outstanding task and the root ticket exactly once", () => {
    assert.equal(client.ticketOwners("valid"), true);
    for (const bad of ["forget ticket", "end ticket twice", "cut cleanup"]) {
        refused(() => client.ticketOwners(bad), bad);
    }
});

test("Ticket crosses the production publication boundary including its failed and closed waits", () => {
    assert.equal(client.ticketValid(""), true);
    assert.equal(client.ticketValid("single"), true);
    for (const bad of [
        "entry",
        "entrySite",
        "module",
        "input",
        "offset",
        "result",
        "error",
        "origin",
        "capture",
        "neighbor",
        "hidden",
        "scope",
        "inactive",
        "local",
        "guard",
        "callee",
        "target",
        "unused",
        "place",
        "badguard",
        "pending",
        "exclude yes",
        "exclude no",
        "effect",
        "form",
        "live",
        "duty",
        "opposite",
        "circular",
        "cycle",
    ]) {
        refused(() => client.ticketValid(bad), bad);
    }
    for (const bad of [
        "false exclusion",
        "exchange jump",
        "cut cleanup",
        "wrong use",
        "swapped uses",
        "lost close",
        "ready and outstanding",
        "duplicate delivery",
        "wrong point",
        "wrong owner",
        "no deliveries",
        "lost index",
        "lost backing",
        "missing action use",
        "missing error",
        "wrong interval",
        "duplicate scope",
        "stale reply",
        "missing root",
        "missing empty",
        "missing resumed",
        "truncated interval",
        "include holding",
    ]) {
        refused(() => client.ticketMutation(bad), bad);
    }
});

test("P6 jumps use the matching loop and the reason of an uncaught error survives a close", () => {
    for (const good of ["break", "continue", "continue step", "failed close"]) {
        assert.equal(client.transfers(good), true, good);
    }
    for (const bad of [
        "break to step",
        "continue after",
        "other loop",
        "close to handler",
        "closed as ordinary",
        "lost close error",
        "changed error",
    ]) {
        refused(() => client.transfers(bad), bad);
    }
    for (const bad of ["break to step", "false finalizer", "other protect", "handler beside", "stale arrival"]) {
        refused(() => client.ticketMutation(bad), bad);
    }
});

test("P6 displaces just the waiting rows crossed by an error or a jump from a finalizer", () => {
    for (const good of ["error outward", "break outward", "local break", "leave close"]) {
        assert.equal(client.nestedTransfer(good), true, good);
    }
    for (const bad of ["keep displaced", "drop outer", "keep close"]) {
        refused(() => client.nestedTransfer(bad), bad);
    }
});

test("P5 checks the index read before both the incoming transfer and old end", () => {
    assert.equal(client.indexedUses("valid"), true);
    for (const change of ["missing read", "root", "recipient", "missing end read"]) {
        refused(() => client.indexedUses(change), change);
    }
});

test("P6 a guard at one start may change only unconditionally at that start", () => {
    assert.equal(client.guardedChanges(false), true);
    assert.equal(client.guardedChanges(true), false);
});

test("P2 a union projection cannot strengthen a read loan to mutable access", () => {
    assert.equal(client.reborrow(false, false), true);
    assert.equal(client.reborrow(true, true), true);
    assert.equal(client.reborrow(true, false), true);
    assert.equal(client.reborrow(false, true), false);
});
