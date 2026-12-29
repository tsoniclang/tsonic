import assert from "node:assert/strict";
import { pairs, random, runs } from "../../escapes/number-bounds.mjs";
import { runSet } from "./run.mjs";

// Each function compares the generic and written operations. It returns the names of any differences.
const calls = [{ call: "run", gives: "" }];

export async function numberBounds(compiler, { every, from, count }, options) {
    let comparisons = 0;
    function* cases() {
        for (const [position, members] of pairs.entries()) {
            if (position % every !== from) {
                continue;
            }
            const sample = runs(members);
            comparisons += sample.count;
            yield { name: members.join(" | "), source: sample.source, calls };
        }
        for (let seed = 1; seed <= count; seed += 1) {
            yield { ...random(seed), calls };
        }
    }
    const { counts } = await runSet(compiler, cases(), options);
    assert.ok(comparisons > 0);
    return { ...counts, comparisons };
}
