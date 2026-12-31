import assert from "node:assert/strict";
import { closing } from "./releases.mjs";
import { least, programs } from "../../escapes/unions/bodies.mjs";
import { judge } from "../../escapes/unions/judge.mjs";
import { compareCalls } from "../comparison/compare.mjs";
import { prepare, runSet } from "./run.mjs";

function calls({ source, ways }, options) {
    return judge(source, ways, options).gives.map((answer, way) => ({ call: "run", with: [way], ...answer }));
}

// Reduction keeps a difference in the result, not a check that refuses the smaller program.
async function differs(compiler, sample, options) {
    const checked = prepare(compiler, sample.source, false, true);
    if (!checked.program) {
        return false;
    }
    const name = "smaller";
    const expected = calls(sample, options);
    const { answers } = await runSet(compiler, [{ name, checked, calls: expected, inspect: () => {} }], options);
    return compareCalls(expected, answers.get(name)).length !== 0;
}

export async function bodies(compiler, { count, seed }, options) {
    const wrong = [];
    function* cases() {
        let position = 0;
        for (const sample of programs(count, seed, undefined, closing("start"))) {
            const name = `body ${seed} / ${position++} / ${sample.name}`;
            const checked = prepare(compiler, sample.source, false, true);
            if (!checked.program) {
                assert.ok(checked.outcome.refused?.length, name);
                yield { name, checked, refused: true };
                continue;
            }
            const expected = calls(sample, options);
            yield {
                name,
                checked,
                calls: expected,
                async inspect(result) {
                    const differences = compareCalls(expected, result);
                    if (!differences.length) {
                        return;
                    }
                    const small = await least(sample, async next => {
                        try {
                            return await differs(compiler, next, options);
                        } catch {
                            return false;
                        }
                    });
                    wrong.push(`${name} ${differences.join(", ")}\n${small.source}`);
                },
            };
        }
    }
    const { counts } = await runSet(compiler, cases(), options);
    assert.deepEqual(wrong.slice(0, 5), [], `${wrong.length} of ${count} bodies`);
    assert.ok(counts.programs - counts.refused > count / 2);
    return { seed, ...counts };
}
