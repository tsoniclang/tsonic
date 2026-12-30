// What the test of a target does with the shared cases.
import assert from "node:assert/strict";
import { compareCalls } from "./comparison/compare.mjs";
import { build } from "./current.mjs";
import { callAll } from "./emitted.mjs";
import { found, requests } from "./comparison/judge.mjs";
import { projectOf, readCases } from "./read.mjs";

export async function calledCases() {
    const cases = (await readCases()).filter(({ content }) => content.calls !== undefined);
    assert.equal(new Set(cases.map(row => row.name)).size, cases.length, "two cases with one name");
    return cases;
}

// A run may divide the cases of one test among processes. TSONIC_CASE_PART is "2/8" in the second of eight.
// Every case is in exactly one part. Without the variable the only part has all of them.
export function part(cases, text = process.env.TSONIC_CASE_PART) {
    if (text === undefined) {
        return cases;
    }
    const [, position, count] = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text) ?? [];
    assert.ok(Number(position) <= Number(count), "TSONIC_CASE_PART is " + text);
    return cases.filter((_, index) => index % Number(count) === Number(position) - 1);
}

// One case after the other, with an output that Node can load.
async function eachAlone(rows) {
    const results = [];
    for (const { output, calls } of rows) {
        results.push((await callAll(output, calls)).calls);
    }
    return results;
}

function* prepared(compiler, cases) {
    for (const { name, content } of cases) {
        const { project, program, differences } = found(compiler, content);
        yield { name, project, program, differences, calls: content.calls };
    }
}

export async function runCalls(compiler, cases, options) {
    const { rows, results, wrong } = await runBatch(compiler, prepared(compiler, cases), options);
    rows.forEach(({ name, calls }, i) =>
        wrong.push(...compareCalls(calls, results[i], options?.target).map(text => name + " " + text)),
    );
    return { ran: rows.length, wrong };
}

// `runAll` gets { name, calls, output } of all cases and gives the results of the calls of each. `pending` has the
// names of the cases that wait for something that the target does not have yet.
export async function runBatch(compiler, cases, { runAll = eachAlone, pending = [] } = {}) {
    const rows = [],
        inputs = [],
        wrong = [],
        waiting = new Set();
    for (const { name, project, program, differences, calls } of cases) {
        if (differences.length > 0) {
            wrong.push(name + " " + differences.join("; "));
            continue;
        }
        const argumentsOnly = requests(calls);
        const output = await compiler.emit(project, argumentsOnly, program);
        if (output.failed === undefined) {
            rows.push({ name, calls, output });
            inputs.push({ name, calls: argumentsOnly, output });
        } else if (/^[A-Z]+_UNSUPPORTED /.test(output.failed)) {
            waiting.add(name);
        } else {
            wrong.push(name + " not emitted: " + output.failed);
        }
    }
    const listed = new Set(pending);
    if (listed.size !== pending.length) {
        wrong.push("a name is twice in the list of the cases that wait");
    }
    for (const name of listed) {
        if (!waiting.has(name)) {
            wrong.push(name + " is in the list and does not wait");
        }
    }
    for (const name of waiting) {
        if (!listed.has(name)) {
            wrong.push(name + " waits and is not in the list");
        }
    }
    const results = await runAll(inputs);
    assert.equal(results.length, rows.length);
    return { rows, results, wrong };
}

// The same source as a library in which every function is exported.
function opened(content) {
    const open = text => text.replace(/(^|[};] ?)(?=(?:async )?function[* ])/gm, "$1export ");
    const { source } = content;
    if (typeof source === "string") {
        return { ...content, source: open(source), library: true };
    }
    return Array.isArray(source) ? { ...content, source: source.map(open), library: true } : null;
}

async function* outputs(program, positions, { emit, single }) {
    const output = await emit(program, positions);
    if (!(await single(output))) {
        yield output;
    } else if (positions.length > 1) {
        for (const position of positions) {
            yield* outputs(program, [position], { emit, single });
        }
    }
}

// The output of every function of the accepted cases. `single` says that one of the entries cannot be called from outside.
export async function everyOutput(api, cases, { emit, single, check }) {
    const wrong = [];
    let emitted = 0;
    for (const { name, content } of cases) {
        const row = content.accepted !== undefined ? opened(content) : null;
        if (row === null) {
            continue;
        }
        try {
            const { assembly } = api.checkSource(build(api, projectOf(row)));
            if (assembly === null) {
                continue;
            }
            for await (const output of outputs(assembly, [...api.programEntries(assembly.program).keys()], {
                emit,
                single,
            })) {
                const text = await check(output);
                if (text !== null) {
                    wrong.push(name + " " + text);
                }
            }
            emitted += 1;
        } catch (error) {
            wrong.push(name + " " + error.message);
        }
    }
    return { emitted, wrong };
}
