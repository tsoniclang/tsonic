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

const declarations = [
    [
        "a written equality accepts the same primitive",
        "type Only<T extends int32> = T; type R = Only<int32>;",
        "accepted",
    ],
    [
        "a written equality checks the supplied argument",
        "type Only<T extends int32> = T; type R = Only<boolean>;",
        "BOUND01",
    ],
    [
        "a stored union does not satisfy a choice of primitives",
        "type Only<T extends int32 | boolean> = T; type R = Only<int32 | boolean>;",
        "BOUND01",
    ],
    [
        "an alternative can satisfy a choice of primitives",
        "type Only<T extends int32 | boolean> = T; type R = Only<boolean>;",
        "accepted",
    ],
    ["a default supplies the omitted argument", "type Only<T extends int32 = int32> = T; type R = Only;", "accepted"],
    ["a default must also satisfy its bound", "type Only<T extends int32 = boolean> = T;", "BOUND01"],
    [
        "an equation follows the enclosing tuple",
        "type Same<U, T extends U> = T; type R = Same<boolean, int32>;",
        "BOUND01",
    ],
    [
        "an ordinary constructor accepts an arbitrary argument",
        "class Box<T> {} type Apply<F extends typefn<1>> = F<int32>; type R = Apply<Box>;",
        "accepted",
    ],
    [
        "a constructor cannot narrow its promised domain",
        "class Box<T extends int32> {} type Apply<F extends typefn<1>> = F<int32>; type R = Apply<Box>;",
        "KIND02",
    ],
    [
        "a same-domain constructor is admissible",
        "class Box<T extends int32> {} type Apply<F extends typefn<[int32]>> = F<int32>; type R = Apply<Box>;",
        "accepted",
    ],
    [
        "applying a constructor checks the promised argument",
        "type Apply<F extends typefn<[int32]>> = F<boolean>;",
        "BOUND01",
    ],
    [
        "constructor promises hold for the full input domain",
        "type Constant<T> = int32; type Apply<F extends typefn<1, int32>> = F<boolean>; type R = Apply<Constant>;",
        "accepted",
    ],
    [
        "a sampled fit does not prove a constructor result",
        "type Id<T> = T; type Apply<F extends typefn<1, int32>> = F<int32>; type R = Apply<Id>;",
        "KIND02",
    ],
    [
        "a field requirement admits a matching record",
        "type Has<T extends { n: int32 }> = T; type Use = Has<{ n: int32 }>;",
        "accepted",
    ],
    [
        "a field requirement refuses the wrong record",
        "type Has<T extends { n: int32 }> = T; type Use = Has<{ n: boolean }>;",
        "BOUND01",
    ],
];
for (const [name, text, expected] of declarations) {
    test(name, () => {
        const imports = text.includes("typefn") ? 'import { typefn } from "lang:comptime"; ' : "";
        assert.equal(client.checkHeader(Buffer.from(imports + text)), expected);
    });
}
