import assert from "node:assert/strict";
import { target } from "../../../build/target.mjs";
import { test } from "node:test";
import { compileClient } from "@tsonic/host/build";

test("only a direct successful Next can consume the expression without a statement", async () => {
    const api = await compileClient("test/programs/applications/reading.ts", {
        contracts: target.contracts,
        hostRoots: ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"],
    });
    const program = api.ticketProgram();
    assert.equal(api.ticketBindings(program), true);
    assert.equal(api.ticketBindings(api.failingTicketProgram()), true);
    assert.equal(api.expressionInputs(program, 4), 0);
    assert.equal(api.expressionInputs(program, 5), 1);
    assert.equal(api.expressionInputs(program, 10), 0);
    assert.equal(api.expressionInputs(program, 11), 1);
    assert.equal(api.immediate(program, 4), 5);
    assert.equal(api.immediate(program, 10), 11);
    assert.equal(api.immediate(program, 5), null);
    assert.equal(api.immediate(program, 6), null);
    assert.equal(api.immediate(program, 11), null);
});
