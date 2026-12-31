import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/public/client.tsonic.ts");
});

test("a discarded error cannot hide a nested error or a finding saved for later", () => {
    for (const ceiling of [0, 1]) {
        assert.equal(client.nestedTrial(ceiling), true);
        assert.equal(client.withdrawn(ceiling), ceiling === 0 ? "limit SYN02" : "SYN02");
    }
});

test("a limit shows the place and the requests that led there, from the last to the first", () => {
    const check = client.nested();
    assert.deepEqual([check.assembly, check.issue, check.diagnostics.length], [null, null, 0]);
    const { trail, ...facts } = check.limit;
    assert.deepEqual(facts, {
        kind: "budget",
        dimension: "evaluationSteps",
        used: 7,
        requested: 4n,
        ceiling: 8,
        operation: "constant",
    });
    assert.deepEqual(
        trail.map(row => ({ ...row })),
        [
            { instance: "app", module: "inner", start: 30, end: 31, text: null },
            { instance: "app", module: "middle", start: 20, end: 21, text: null },
            { instance: "app", module: "outer", start: 10, end: 11, text: null },
        ],
    );
});

test("each kind of detail has its facts, and null for the others", () => {
    const none = {
        spelling: null,
        production: null,
        expected: null,
        actual: null,
        expectedSource: null,
        actualSource: null,
        reason: null,
    };
    const details = {
        plain: {},
        reference: { spelling: "name" },
        expectedName: { spelling: "name", expected: "wanted" },
        wanted: { expected: 3 },
        difference: { expected: 1, actual: "found" },
        fault: { actual: "ZeroDivisor", reason: "Division by zero" },
        decorator: { spelling: "mark", production: "Decorator" },
        unsupported: { production: "Statement", actual: "Word", actualSource: "enum", reason: "Use a union" },
        types: { expected: "List", expectedSource: "int32[]", actual: "Nominal", actualSource: "Metres" },
        missing: { spelling: "add", actual: "Array", actualSource: "string[1]" },
    };
    for (const [name, facts] of Object.entries(details)) {
        assert.deepEqual({ ...client[name]() }, { ...none, ...facts }, name);
    }
});
