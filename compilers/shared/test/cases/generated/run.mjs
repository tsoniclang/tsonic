// The sets supply programs and comparisons. A set can compare a group of answers as well as each with a model.
import assert from "node:assert/strict";
import { compareCalls } from "../comparison/compare.mjs";
import { projectOf } from "../read.mjs";
import { runBatch } from "../runner.mjs";

export function prepare(compiler, source, turn, boundary) {
    const project = projectOf({ source, library: true, turn, boundary, ambient: { app: ["lang:all"] } });
    return { project, ...compiler.prepare(project) };
}

export async function runSet(compiler, cases, options) {
    const names = new Set(),
        answers = new Map();
    const modeled = new Set(),
        inspections = new Map();
    const counts = { programs: 0, refused: 0, calls: 0 };
    function* prepared() {
        for (const { name, source, turn, boundary, checked, refused, calls, inspect } of cases) {
            assert.ok(!names.has(name), "duplicate program " + name);
            names.add(name);
            counts.programs += 1;
            const { project, program, outcome } = checked ?? prepare(compiler, source, turn, boundary);
            if (refused) {
                if (refused === true) {
                    assert.ok(outcome.refused?.length, name + " " + JSON.stringify(outcome));
                } else {
                    assert.deepEqual(
                        outcome.refused?.map(row => row.code),
                        refused,
                        name,
                    );
                }
                counts.refused += 1;
                continue;
            }
            assert.ok(program, name + " " + JSON.stringify(outcome));
            if (inspect) {
                inspections.set(name, inspect);
            } else if (calls) {
                modeled.add(name);
            }
            yield { name, project, program, calls: calls ?? [{ call: "run" }], differences: [] };
        }
    }
    // Shared tests stop at the same boundary where a target would receive a checked program.
    if (options?.prepareOnly) {
        let accepted = 0;
        for (const _ of prepared()) {
            accepted += 1;
        }
        assert.equal(accepted, counts.programs - counts.refused);
        assert.ok(accepted > 0, "a generated group must prepare at least one program");
        return { counts };
    }
    const { rows, results, wrong } = await runBatch(compiler, prepared(), options);
    assert.deepEqual(wrong, []);
    const waiting = options?.pending?.length ?? 0;
    assert.equal(
        rows.length,
        counts.programs - counts.refused - waiting,
        "every accepted program ready for this target ran",
    );
    assert.ok(rows.length > 0, "a generated group must run at least one program");
    for (const [i, { name, calls }] of rows.entries()) {
        const result = results[i];
        assert.equal(result.length, calls.length, name);
        for (const [index, value] of result.entries()) {
            assert.ok(
                value && !("failed" in value),
                name + " " + JSON.stringify(calls[index]) + " " + JSON.stringify(value),
            );
        }
        if (inspections.has(name)) {
            await inspections.get(name)(result);
        }
        if (modeled.has(name)) {
            assert.deepEqual(compareCalls(calls, result), [], name);
        }
        counts.calls += result.length;
        answers.set(name, result);
    }
    return { answers, counts };
}
