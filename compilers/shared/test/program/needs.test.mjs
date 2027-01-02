import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/needs.tsonic.ts");
});

test("substitutions preserve order, multiplicity, term, length and both id spaces", () => {
    const [ab, ba, aa, nested, other, prefix, again, nestedAgain, term, last] = api.substitutions();
    assert.equal(new Set([ab, ba, aa, nested, other, prefix]).size, 6);
    assert.equal(ab, 0); // The direct argument and the nested one both have position zero.
    assert.equal(again, ab);
    assert.equal(nestedAgain, nested);
    assert.deepEqual([term, last], [2, 1]);
});

test("a call keeps its dispatch suppliers and both arrow paths", () => {
    assert.equal(api.dispatch(), true);
});

test("a member keeps the same effects, modes and loans for uniform and conditional answers", () => {
    assert.equal(api.declaredContract(true), true);
    assert.equal(api.declaredContract(false), true);
});

test("each rule has one heading and each transition refers to its own rule", () => {
    assert.equal(api.ruleNames("Supply"), true);
    assert.throws(() => api.ruleNames("Bound"), /Duplicate generic rule/);
    assert.throws(() => api.ruleNames(""), /design heading/);
});

test("a supplied form keeps its outer operation, open argument and closed argument", () => {
    assert.equal(api.composedSupply(), true);
});
