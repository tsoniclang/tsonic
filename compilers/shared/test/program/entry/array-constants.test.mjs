import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/array-constants.tsonic.ts");
});

test("a sparse constant checks its changed positions, types and exact zero value", () => {
    for (const change of ["last", "huge", "all zero", "negative zero", "present false"]) {
        assert.equal(api.filled(change), true, change);
    }
    for (const change of ["past end", "scalar", "text", "wrong domain", "zero", "absent", "no zero"]) {
        assert.equal(api.filled(change), false, change);
    }
});

test("an empty or half-zero array must be dense, a majority of zeros must be sparse", () => {
    assert.equal(api.dense(0, 0, 0, false), true);
    assert.equal(api.dense(4, 4, 2, false), true);
    assert.equal(api.filled("half"), false);
    assert.equal(api.dense(4, 4, 1, false), false);
    assert.equal(api.dense(4, 3, 3, false), false);
    assert.equal(api.dense(4, 4, 4, true), false);
});
