import assert from "node:assert/strict";
import test from "node:test";
import { compileClient, targetInputs } from "@tsonic/host/build";
import { limited, memoryCheck } from "../../support/build.mjs";
import { fixture, installed } from "../../command/installed.mjs";

const call = "more 3\ncheck\n";
const wait = call + "tick\n";
const rounds = wait + "more 2\ncheck\ntick\nmore 1\ncheck\ntick\n";
const end = "record\nend 7\n";
const traces = [
    ["empty", "more 0\n" + end + "returned\n"],
    ["ready", rounds + "more 0\n" + end + "returned\n"],
    ["queued", rounds + "more 0\n" + end + "returned\n"],
    ["check", call + end + "failed check failed\n"],
    ["delivery", wait + end + "failed delivery failed\n"],
    ["close", wait + "waiting 1\n" + end + "closed 0\n"],
];

const hook = "record\nendTicket\nE\nend 7\n";
const failed = hook + "failed E_error\n";
const endings = [
    ["empty", "more 0\n" + hook + "returned\n"],
    ["end", "more 0\n" + failed],
    ["check", call + failed],
    ["close", wait + "waiting 1\n" + failed],
];

const hostRoots = ["test/program/ownership/ticket.tsonic.ts", "test/program/ownership/ending.tsonic.ts"];

test("Ticket exposes its failure channel without inventing a catch for its finalizer", async () => {
    const api = await compileClient("test/programs/ticket/readers.tsonic.ts", {
        hostRoots,
        contracts: targetInputs(".").contracts,
    });
    assert.equal(api.ticketTrace(), true);
    assert.equal(api.effects(api.ticketAssembly(), 2), true);
    assert.equal(api.effects(api.failingTicketAssembly(), 3), true);
});

test("checked Ticket runs the finalizer before ending its owner on every exit", async () => {
    const expected = [...traces, ...endings].map(([, trace]) => trace).join("");
    for (const check of [{ flags: ["-O3"] }, memoryCheck()]) {
        const app = await installed("ticket", fixture("ticket"), check);
        const result = limited(app, [], {}, check);
        assert.equal(result.code, 0, result.errors);
        assert.equal(result.out, expected);
    }
});
