import assert from "node:assert/strict";
import { target } from "../../../build/target.mjs";
import { test } from "node:test";
import { compileClient } from "@tsonic/host/build";

test("Ticket has a selected predicate, wait, delivery and finalizer for both end contracts", async () => {
    const api = await compileClient("test/programs/applications/reading.ts", {
        contracts: target.contracts,
        hostRoots: ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"],
    });
    assert.equal(api.ticketBindings(api.ticketAssembly()), true);
    assert.equal(api.ticketBindings(api.failingTicketAssembly()), true);
});
