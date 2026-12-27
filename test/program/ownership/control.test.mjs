import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/ownership/control.tsonic.ts"); });

test("Ticket retains the same close, ticket end and three destinations at every storage demand", () => {
    for (const mode of ["none","one","all"]) assert.equal(api.ticketControl(mode), true, mode);
});

test("a projection cannot silently select a different body", () => {
    assert.throws(() => api.unknownBody(), /body|index|range|row|bounds/i);
});

test("the local tick has a unique maker but its foreign task has no frame body", () => {
    assert.equal(api.tickFrame(), true);
});
