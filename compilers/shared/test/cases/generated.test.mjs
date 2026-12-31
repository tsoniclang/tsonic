import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { bodies } from "./generated/bodies.mjs";
import { chains, compareChains, compareTrees } from "./generated/chains.mjs";
import { compareCombinations, compareImmediateClear, compareStoredTasks } from "./generated/combinations.mjs";
import { conditions, checkConditions } from "./generated/conditions.mjs";
import { compareConstants } from "./generated/constants.mjs";
import { compareForms } from "./generated/forms/programs.mjs";
import { givenAway } from "./generated/given-away.mjs";
import { inputs } from "./generated/inputs.mjs";
import { knownArms } from "./generated/known-arms.mjs";
import { numberBounds } from "./generated/number-bounds.mjs";
import { bytePairs, compareNumbers, integer, powers, rounding } from "./generated/numeric.mjs";
import { groups, runPairs } from "./generated/pairs.mjs";
import { compareReleases } from "./generated/releases.mjs";
import { compareUnions } from "./generated/unions.mjs";
import { writtenComparisons } from "./generated/written.mjs";

test("the shared compiler prepares every generated set without a target", async t => {
    const options = { prepareOnly: true };
    let total = 0,
        refused = 0;
    async function check(name, generate, ...args) {
        await t.test(name, async part => {
            const counts = await generate(current, ...args, options);
            assert.equal(counts.calls, 0);
            total += counts.programs;
            refused += counts.refused;
            part.diagnostic(JSON.stringify(counts));
        });
    }
    await check("unions", compareUnions);
    await check("local combinations", compareCombinations, false);
    await check("thread combinations", compareCombinations, true);
    await check("immediate task close", compareImmediateClear);
    await check("stored tasks", compareStoredTasks);
    await check("constants", compareConstants);
    await check("inputs", inputs, { start: 1, count: 300 });
    await check("forms", compareForms, 37);
    await check("nested releases", compareReleases, 80);
    await check("chains", compareChains, chains);
    await check("trees", compareTrees, 24);
    await check("rounding", compareNumbers, rounding());
    for (const signed of [true, false]) {
        for (const width of [8, 16, 32, 64]) {
            const type = (signed ? "int" : "uint") + width;
            await check(type + " limits", compareNumbers, integer(width, signed));
            await check(type + " powers", compareNumbers, powers(width, signed));
        }
        await check(signed ? "int8 pairs" : "uint8 pairs", compareNumbers, bytePairs(signed));
    }
    await check("number bounds", numberBounds, { every: 9, from: 0, count: 60 });
    await check("given away", givenAway, 8);
    await check("known arms", knownArms, 4000);
    await check("bodies", bodies, { count: 1000, seed: 1 });
    for (const group of conditions({ count: 400, step: 97, first: 0 })) {
        await check(group[0], checkConditions, group);
    }
    for (const group of groups({ from: 0 })) {
        await check(group[0], runPairs, group, true);
    }
    await check("written comparisons", writtenComparisons);
    t.diagnostic(JSON.stringify({ programs: total, refused, accepted: total - refused }));
});

test("nested finalizer paths prepare for every target", async () => {
    const { compareFinalizers } = await import("./generated/finalizers.mjs");
    await compareFinalizers(current, { prepareOnly: true }, true);
});

test("every pair of strict operands prepares in one program", async () => {
    const { compareOperandOrder } = await import("./generated/operand-order.mjs");
    await compareOperandOrder(current, { prepareOnly: true });
});
