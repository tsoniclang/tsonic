import assert from "node:assert/strict";
import { target } from "../../../build/target.mjs";
import { before, test } from "node:test";
import { compileClient } from "@tsonic/host/build";

const control = new URL("../test/program/control/", import.meta.resolve("@tsonic/host/build"));
const { emissionCoverage, sequentialCoverage } = await import(new URL("emission.mjs", control));

let api;
before(async () => {
    api = await compileClient("test/programs/applications/reading.ts", {
        contracts: target.contracts,
        hostRoots: [
            "src/index.ts",
            "test/program/client.tsonic.ts",
            "test/program/bodies/phase.tsonic.ts",
            "test/program/bodies/read.tsonic.ts",
            "test/program/bodies/variants.tsonic.ts",
            "test/program/bodies/coverage.tsonic.ts",
            "test/program/ownership/ticket.tsonic.ts",
            "test/program/ownership/ending.tsonic.ts",
        ],
    });
});

test("Ticket has a selected predicate, wait, delivery and finalizer for both end contracts", () => {
    assert.equal(api.ticketBindings(api.ticketAssembly()), true);
    assert.equal(api.ticketBindings(api.failingTicketAssembly()), true);
});

test("omitting the replacement on clear fails even after every signal has been read", () => emissionCoverage(api));

test("a sequential completion is native but omitting an empty break or test fails", () => sequentialCoverage(api));
