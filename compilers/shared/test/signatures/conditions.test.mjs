import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../../bootstrap/client.mjs";

let client;
before(async () => {
    client = await compileClient("test/signatures/conditions.tsonic.ts");
});

const cases = [
    "reordered alternatives carry the same rights",
    "a wider disjunction accepts every stated case",
    "an uncovered open alternative stays undecided",
    "independent conjuncts can use different stated alternatives",
    "no Cartesian product of unrelated disjunctions",
    "equality projects through a second subject",
    "circular equality supplies no unrelated evidence",
    "a disjoint closed choice is impossible",
    "one matching closed choice is sufficient",
    "a stored union is distinct from a choice of types",
    "field access, record admission and capture agree across a bounded arm and a class",
    "a nullability mismatch prevents all three field projections",
    "a later member can use evidence completed after a circular dependency",
    "work refusal while expanding a premise records the limit and invalidates the question",
];
for (const [index, name] of cases.entries()) {
    test(name, () => {
        const text = index < 10 || index >= 12 ? "class Box<X, Y> {}" : "class Row { n: string; } class Box<X, Y> {}";
        assert.equal(client.exercise(Buffer.from(text), index), true);
    });
}
