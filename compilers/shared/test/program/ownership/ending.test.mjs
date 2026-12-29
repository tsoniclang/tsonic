import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../../../bootstrap/client.mjs";

// The error slot for a failed end is distinct from the saved error of
// check(). The finalizer has already run by the time this action starts.
test("Ticket delivers the later end error to the caller or closer exactly once", async () => {
    const client = await compileClient("test/program/ownership/ending.tsonic.ts");
    assert.equal(client.acceptsExternalHook(), false);
    assert.equal(client.closeAnswer(false), true);
    assert.equal(client.closeAnswer(true), false);
    assert.equal(client.endingTrace("success"), "record endTicket closeSequence end return");
    assert.equal(client.endingTrace("end"), "record endTicket closeSequence end caller-end-error");
    assert.equal(client.endingTrace("check"), "check-error record endTicket closeSequence end caller-end-error");
    assert.equal(client.endingTrace("close"), "closeTask record endTicket closeSequence end closer-end-error");
});

test("a target client and the shared fixture use one compiler package", async () => {
    const hostRoots = ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"];
    const client = await compileClient("test/program/ownership/target.tsonic.ts", { hostRoots });
    assert.equal(client.sizeOfEntry(client.ticketProgram()), client.sizeOfEntry(client.failingTicketProgram()));
    assert.ok(client.sizeOfEntry(client.ticketProgram()) > 0);
});

test("Ticket selection keeps the final call on its proof point across all resumptions", async () => {
    const api = await compileClient("test/program/client.tsonic.ts", {
        roots: ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"],
    });
    const ordinary = api.sample(api.ticketAssembly(), "run");
    const failing = api.sample(api.failingTicketAssembly(), "run");
    assert.ok(ordinary.statements > 0);
    assert.equal(failing.statements, ordinary.statements);
    assert.equal(failing.expressions, ordinary.expressions);
});
