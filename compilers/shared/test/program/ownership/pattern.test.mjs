import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/ownership/pattern.tsonic.ts");
});

test("a skipped slot owns both the inner gap and the open suffix", () => {
    assert.equal(api.intervals(true, false, true), "0:0:4,1:2:4,3:*:4");
});

test("a tail after two named items preserves both empty gaps", () => {
    assert.equal(api.intervals(true, true, true), "0:0:4,1:2:4,3:3:4,3:*:5");
});

test("residual storage has no destination and does not include the tail", () => {
    assert.equal(api.intervals(true, true, false), "0:0:-,1:2:-,3:3:-,3:*:5");
    assert.equal(api.intervals(false, false, false), "0:*:-");
    assert.equal(api.intervals(false, true, false), "0:0:-,0:*:5");
});

test("another operation and an index past the last gap are compiler errors", () => {
    assert.throws(() => api.invalid(true), /UnpackList/);
    assert.throws(() => api.invalid(false), /interval/);
});
