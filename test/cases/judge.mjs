import { compare, compareCalls } from "./compare.mjs";
import { cut } from "./limits.mjs";
import { projectOf } from "./read.mjs";

// The current compiler throws this for a part that is not written yet.
const unwritten = error => error instanceof Error && /Unimplemented/.test(error.name + " " + error.message);

function checked(compiler, project, content) {
    const differences = compare(project, content, compiler.check(project));
    for (const dimension of content.cuts ?? []) {
        const { outcome, differences: wrong } = cut(compiler.check, project, dimension);
        const other = outcome === null ? [] : compare(project, content, outcome);
        differences.push(...wrong, ...other.map(text => "with the smallest " + dimension + ": " + text));
    }
    return differences;
}

// `result` is "agrees", "differs" or "not written yet". `called` says whether the calls ran.
export async function judge(compiler, content) {
    const project = projectOf(content);
    let differences, called = false;
    try {
        differences = checked(compiler, project, content);
    } catch (error) {
        if (unwritten(error)) return { result: "not written yet", differences: [error.message], called };
        return { result: "differs", differences: ["failed: " + (error instanceof Error ? error.stack.split("\n").slice(0, 2).join(" ") : String(error))], called };
    }
    if (differences.length === 0 && content.calls !== undefined) {
        const found = await compiler.call(project, content.calls);
        called = found !== null;
        if (called) differences = found.failed === undefined ? compareCalls(content.calls, found.calls) : ["not emitted: " + found.failed];
    }
    return { result: differences.length === 0 ? "agrees" : "differs", differences, called };
}
