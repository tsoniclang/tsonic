import assert from "node:assert/strict";
import { releasedOnce, sources } from "../../escapes/given-away.mjs";
import { runSet } from "./run.mjs";

function* cases(every) {
    let number = 0;
    for (const { source, rows } of sources(100, every, true)) {
        const calls = rows.flatMap(({ call }) => [false, true].map(way => ({ call, with: [way] })));
        yield {
            name: "given away " + number++,
            source,
            boundary: true,
            calls,
            inspect(results) {
                for (const [index, result] of results.entries()) {
                    const name = rows[Math.floor(index / 2)].name;
                    assert.ok(releasedOnce(result.gives), `${name} / ${calls[index].with}: ${JSON.stringify(result)}`);
                }
            },
        };
    }
}

export async function givenAway(compiler, every, options) {
    const { counts } = await runSet(compiler, cases(every), options);
    if (!options?.prepareOnly) {
        assert.ok(counts.calls > 0);
    }
    return counts;
}
