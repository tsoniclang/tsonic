import assert from "node:assert/strict";
import { before, test } from "node:test";
import { failure, generate } from "../bodies.mjs";
import { check, exitsOf, instances, plain, start } from "../check.mjs";
import { compare, repaired, several } from "../compare.mjs";

before(start);

test("random bodies with protected regions have the findings that real owners give", () => {
    const seen = several(1, 4000, seed => generate(seed, false, true));
    for (const code of ["FIELD01", "FINISH02", "LOCAL01", "MOVE02"]) assert.ok(seen[code] > 50, JSON.stringify(seen));
});

test("accepted random bodies with protected regions release each owner once and in order", () => {
    const seen = several(1, 4000, seed => repaired(generate(seed, true, true)));
    assert.ok(seen.accepted > 2000 && seen.flags > 1000 && seen.conditions > 50 && seen.choices > 100, JSON.stringify(seen));
});

test("a finalizer completes with the owner present on failure and gone on return", () => {
    const take = { kind: "call", instance: 0, inputs: [0] };
    const fail = { kind: "call", instance: 1, inputs: [] };
    const finish = { kind: "call", instance: 0, inputs: [] };
    const guard = {
        kind: "protect", pending: 1,
        body: [{ kind: "scope", mark: 1, body: [fail, take, { kind: "return" }] }],
        finalizer: [{ kind: "scope", mark: 2, body: [finish] }],
    };
    const body = {
        slots: [{ kind: "input", type: 1 }, { kind: "pending", scope: 3, type: failure }],
        operations: [{ kind: "scope", mark: 3, body: [guard] }], scopes: 4,
    };
    const { answer, finds } = check(body, instances);
    assert.deepEqual(finds, []);
    const resume = guard.finalizer[0].id;
    const prefix = "0 " + resume + " completed ";
    assert.equal([...exitsOf(answer, body).keys()].filter(key => key.startsWith(prefix)).length, 2);
    const facts = plain(answer, body);
    assert.throws(() => facts.exit(0, resume, "completed"), /ambiguous/);
    compare(body, {}, "two ways through the finalizer");
});
