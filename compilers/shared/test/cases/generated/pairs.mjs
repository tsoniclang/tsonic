import assert from "node:assert/strict";
import { closing } from "./releases.mjs";
import { programs as led } from "../../escapes/led.mjs";
import { programs as shapes } from "../../escapes/open/shapes.mjs";
import { programs as ways } from "../../escapes/open/ways.mjs";
import { programs as results } from "../../escapes/results.mjs";
import { modelled } from "../../escapes/unions/model.mjs";
import { prepare, runSet } from "./run.mjs";

export function groups({ every, from }) {
    // Only one member of a result test. The pairs have the expectation of their first member.
    return [
        ["results", results(every ?? 37, from, closing("close")), ["text"], [[0], [1]], 400],
        ["led", led(every ?? 61, from, closing("close")), ["released", "thrown"], [[]], 400],
        ["ways", ways(every ?? 397, from, closing("x")), ["generic", "written"], [[0], [5]], 100],
        ["shapes", shapes(every ?? 4, from, closing("x")), ["generic", "written"], [[0], [5]], 400],
    ];
}

export async function runPairs(compiler, [group, samples, members, inputs, minimum], fullSample, options) {
    let ran = 0;
    function* cases() {
        let number = 0;
        for (const row of samples) {
            if (group === "led" && !row.runs) {
                continue;
            }
            const name = `${group} ${number++} / ${row.name}`;
            const source = row[members[0]],
                checked = prepare(compiler, source, false, true);
            if (!checked.program && members.length === 2) {
                // If the open declaration itself is invalid, writing a concrete type can make it valid.
                // The frontend compares diagnostics, including the declaration without that instantiation.
                yield { name: name + " " + members[0], refused: true, checked };
                continue;
            }
            const calls = inputs.map(given => ({ call: "run", with: given, ...modelled(source, "run", given) }));
            yield { name: name + " " + members[0], checked, calls };
            if (members.length === 2) {
                yield { name: name + " " + members[1], source: row[members[1]], boundary: true, calls };
            }
            ran += 1;
        }
    }
    const { counts } = await runSet(compiler, cases(), options);
    if (fullSample) {
        assert.ok(ran > minimum, group + " " + ran);
    }
    return { ...counts, groups: ran };
}
