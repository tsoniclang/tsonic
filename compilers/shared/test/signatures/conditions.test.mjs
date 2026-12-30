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
    "a written equality supplies Send to the other formal inside the declaration",
    "a sibling gets no reverse premise even for the identical subject",
    "an equation on just one alternative cannot grant Send unconditionally",
];
for (const [index, name] of cases.entries()) {
    test(name, () => {
        if (index >= 14) {
            const condition = index === 16 ? "(U | int32) & Send" : "U & Send";
            const source =
                'import {Send} from "lang:capabilities"; ' +
                "function relay<U, T extends " +
                condition +
                ">(x: U): void {} function outside(): void {}";
            assert.equal(client.exercise(Buffer.from(source), index), true);
            return;
        }
        const text = index < 10 || index >= 12 ? "class Box<X, Y> {}" : "class Row { n: string; } class Box<X, Y> {}";
        assert.equal(client.exercise(Buffer.from(text), index), true);
    });
}
