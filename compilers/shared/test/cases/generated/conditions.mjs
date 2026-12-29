import assert from "node:assert/strict";
import { programs, small } from "../../escapes/unions/conditions.mjs";
import { writes } from "../../escapes/unions/writes.mjs";
import { prepare, runSet } from "./run.mjs";

// Each program tries every assignment of the variables in its condition.
// The generated function counts assignments that left an owner unfinished.
export function conditions({ count, step, first }) {
    return [
        ["condition", programs(count), count / 8],
        ["short condition", small(step, first), 0],
        ["write", writes(count * 2, 1 + first), count / 8],
    ];
}

export async function checkConditions(compiler, [group, sources, minimum], options) {
    function* cases() {
        let position = 0;
        for (const { name: label, duty } of sources) {
            const name = `${group} ${position++} / ${label}`;
            const checked = prepare(compiler, duty, false, true);
            if (!checked.program) {
                assert.ok(checked.outcome.refused?.length, name);
            }
            yield { name, checked, refused: !checked.program, calls: [{ call: "run", gives: 0 }] };
        }
    }
    const { counts } = await runSet(compiler, cases(), options);
    assert.ok(counts.programs - counts.refused > minimum, group);
    return counts;
}
