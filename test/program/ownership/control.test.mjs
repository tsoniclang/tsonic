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

test("ordinary and closing failures retain different recipients, including the hook's own end", () => {
    for (const mode of ["none", "one", "all"]) {
        assert.equal(api.recipients(mode, 0), "caller,closer", mode);
        assert.equal(api.recipients(mode, 1), "caller", mode);
    }
});

test("physical storage never replaces an observable end and a retained arm pulls in its guards", () => {
    for (const mode of ["none","action","type","place","all"]) assert.equal(api.storage(mode), true, mode);
});

test("a guarded clear tests the old presence even when the presence clears at the same start", () => {
    for (const old of [true, false]) assert.equal(api.afterClear(old), old);
});

test("a foreign action cannot read the first suffix bit", () => {
    assert.throws(() => api.unknownAction(), /action/i);
});

test("a foreign call cannot read the next body's first frame decision", () => {
    assert.throws(() => api.unknownCall(), /operation/i);
});

test("storage requests outside the body do not silently disappear", () => {
    for (const place of [false, true]) assert.throws(() => api.unknownRetention(place), /retained/i);
});
