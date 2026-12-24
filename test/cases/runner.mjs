// What the test of a target does with the shared cases.
import assert from "node:assert/strict";
import { compareCalls } from "./compare.mjs";
import { build } from "./current.mjs";
import { callAll } from "./emitted.mjs";
import { found } from "./judge.mjs";
import { projectOf, readCases } from "./read.mjs";

export async function calledCases() {
    const cases = (await readCases()).filter(({ content }) => content.calls !== undefined);
    assert.equal(new Set(cases.map(row => row.name)).size, cases.length, "two cases with one name");
    return cases;
}

// One case after the other, with an output that Node can load.
async function eachAlone(rows) {
    const results = [];
    for (const { output, calls } of rows) results.push((await callAll(output, calls)).calls);
    return results;
}

// `runAll` gets { name, calls, output } of all cases and gives the results of the calls of each. `later` says whether the text of
// `failed` is about something that the target does not have yet.
export async function runCalls(compiler, cases, { runAll = eachAlone, later = () => false } = {}) {
    const rows = [], wrong = [], waiting = [];
    for (const { name, content } of cases) {
        const { project, differences } = found(compiler, content);
        if (differences.length > 0) {
            wrong.push(name + " " + differences.join("; "));
            continue;
        }
        const output = await compiler.emit(project, content.calls);
        if (output.failed === undefined) rows.push({ name, calls: content.calls, output });
        else if (later(output.failed)) waiting.push(name);
        else wrong.push(name + " not emitted: " + output.failed);
    }
    const results = await runAll(rows);
    assert.equal(results.length, rows.length);
    rows.forEach(({ name, calls }, i) => wrong.push(...compareCalls(calls, results[i]).map(text => name + " " + text)));
    return { ran: rows.length, wrong, waiting };
}

// The same source as a library in which every function is exported.
function opened(content) {
    const open = text => text.replace(/(^|[};] ?)(?=(?:async )?function[* ])/gm, "$1export ");
    const { source } = content;
    if (typeof source === "string") return { ...content, source: open(source), library: true };
    return Array.isArray(source) ? { ...content, source: source.map(open), library: true } : null;
}

function* outputs(program, positions, { emit, single }) {
    const output = emit(program, positions);
    if (!single(output)) yield output;
    else if (positions.length > 1) for (const position of positions) yield* outputs(program, [position], { emit, single });
}

// The output of every function of the accepted cases. `single` says that one of the entries cannot be called from outside.
export async function everyOutput(api, cases, { emit, single, check }) {
    const wrong = [];
    let emitted = 0;
    for (const { name, content } of cases) {
        const row = content.accepted !== undefined ? opened(content) : null;
        if (row === null) continue;
        try {
            const { program } = api.checkSource(build(api, projectOf(row)));
            if (program === null) continue;
            for (const output of outputs(program, [...api.programEntries(program).keys()], { emit, single })) {
                const text = check(output);
                if (text !== null) wrong.push(name + " " + text);
            }
            emitted += 1;
        } catch (error) { wrong.push(name + " " + error.message); }
    }
    return { emitted, wrong };
}
