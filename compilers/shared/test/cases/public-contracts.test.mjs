import assert from "node:assert/strict";
import { test } from "node:test";
import { isDeepStrictEqual } from "node:util";
import { compareCalls } from "./comparison/compare.mjs";
import { judge } from "./comparison/judge.mjs";
import { current } from "./current.mjs";
import { evaluationProblems } from "./evaluation.mjs";
import { readCases } from "./read.mjs";

const cases = await readCases(["public-contracts"]);
const programs = new Map(cases.map(row => [row.name.slice("public-contracts/".length), row.content]));

for (const [mutation, name, inputs, wrong] of [
    ["key before base", "places:compound", [0], 213469],
    ["one extra clone", "copy:partial-growth", [0, 1], 12154],
    ["missing cursor release", "cursor:walk", [1], 1237],
]) {
    test("the public contract detects " + mutation, () => {
        const program = programs.get(name);
        const call = program.calls.find(row => isDeepStrictEqual(row.with, inputs));
        assert.ok(call, name);
        assert.deepEqual(evaluationProblems({ ...program, calls: [call] }), []);
        const altered = { ...call, gives: wrong };
        const differences = compareCalls([altered], [{ gives: call.gives }]);
        assert.equal(differences.length, 1);
        assert.match(differences[0], /call 1 run/);
        assert.deepEqual(evaluationProblems({ ...program, calls: [altered] }), [
            'expected [], found ["CONST04 at checked0"]',
        ]);
    });
}

test("every legal compare-exchange pair returns the old value and a release on failure is detected", async () => {
    const program = programs.get("orders:exchange");
    const pair = (success, failure) => ({
        ...program,
        source: program.source.replace(
            "compareExchange<uint32, 4, 1>",
            "compareExchange<uint32, " + success + ", " + failure + ">",
        ),
    });
    for (const success of [0, 1, 2, 3, 4]) {
        for (const failure of [0, 1, 4]) {
            const valid = pair(success, failure);
            assert.deepEqual((await judge(current, valid)).differences, []);
            assert.deepEqual(evaluationProblems(valid), []);
        }
        for (const failure of [2, 3]) {
            const invalid = pair(success, failure);
            const result = await judge(current, invalid);
            assert.equal(result.result, "differs");
            const start = invalid.source.indexOf(">(word, expected") - 1;
            assert.deepEqual(
                result.outcome.refused.map(d => [d.code, d.start, d.end]),
                [["CALL03", start, start + 1]],
            );
        }
    }
});

// This list is independent of the files being enumerated. Losing a refusal matters as much as losing a call.
test("dropping any single public contract case is detected", () => {
    const required = [
        "copy:partial-growth",
        "cursor:walk",
        "cursor:mutate-while-scanning",
        "orders:exchange",
        "orders:release-on-failure",
        "orders:closed-word",
        "places:compound",
        "profile:shadow",
        "providers:unused",
        "providers:unacknowledged",
        "receivers:alias",
        "storage:slide-and-transfer",
        "storage:end-before-handler",
        "storage:live-reader",
        "suspension:early-end",
        "suspension:nested-guard",
    ];
    const missing = rows => required.filter(name => !rows.has(name));
    assert.deepEqual(missing(programs), []);
    for (const name of required) {
        const kept = new Map([...programs].filter(([key]) => key !== name));
        assert.deepEqual(missing(kept), [name]);
    }
});
