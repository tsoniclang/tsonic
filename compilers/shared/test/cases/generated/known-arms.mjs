import assert from "node:assert/strict";
import { closing } from "./releases.mjs";
import { endedOnce, programs } from "../../escapes/unions/known-arms.mjs";
import { runSet } from "./run.mjs";

function* cases(count) {
    let number = 0;
    for (const { name, source, wrong, ways } of programs(count, closing("close"))) {
        const label = `arm ${number++} / ${name}`;
        if (wrong) {
            yield { name: label, source, boundary: true, refused: true };
            continue;
        }
        const calls = Array.from({ length: ways }, (_, way) => ({ call: "run", with: [way] }));
        yield {
            name: label,
            source,
            boundary: true,
            calls,
            inspect(results) {
                for (const [way, result] of results.entries()) {
                    assert.ok(endedOnce(result.gives), `${label} / ${way}: ${JSON.stringify(result)}`);
                }
            },
        };
    }
}

export async function knownArms(compiler, count, options) {
    const { counts } = await runSet(compiler, cases(count), options);
    if (!options?.prepareOnly) {
        assert.ok(counts.calls > count);
    }
    return counts;
}
