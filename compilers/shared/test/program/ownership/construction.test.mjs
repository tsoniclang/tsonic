import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/construction.tsonic.ts");
});

test("first stores in execution order, ignoring impossible replacements", () => {
    for (const form of ["ordinary", "twice", "empty"]) {
        assert.equal(api.run(form), true, form);
    }
    assert.throws(() => api.run("invalid"), /construction store/);
});

test("each store needs a direct field and first occupancy on every possible start", () => {
    for (const form of ["nested", "whole", "other", "duplicate", "outside", "none", "later"]) {
        assert.equal(api.run(form), false, form);
    }
});

test("only a reached complete run with a matching layout and receiver can be grouped", () => {
    for (const form of ["unknown", "short", "dead", "absent", "unreached", "wrong", "interrupted", "mismatch"]) {
        assert.equal(api.run(form), false, form);
    }
});
