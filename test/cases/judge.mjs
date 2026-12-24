import { compare, compareCalls } from "./compare.mjs";
import { cut } from "./limits.mjs";
import { projectOf } from "./read.mjs";

function checked(compiler, project, content, outcome) {
    const differences = compare(project, content, outcome);
    for (const dimension of content.cuts ?? []) {
        const { outcome, differences: wrong } = cut(compiler.check, project, dimension);
        const other = outcome === null ? [] : compare(project, content, outcome);
        differences.push(...wrong, ...other.map(text => "with the smallest " + dimension + ": " + text));
    }
    return differences;
}

// `result` is "agrees" or "differs". `failed` is the text of an internal error of the compiler. `called` says whether the calls ran.
export async function judge(compiler, content) {
    const project = projectOf(content);
    let differences, outcome, called = false;
    try {
        outcome = compiler.check(project);
        differences = checked(compiler, project, content, outcome);
    } catch (error) {
        const failed = error instanceof Error ? error.stack.split("\n").slice(0, 2).join(" ") : String(error);
        return { result: "differs", differences: ["failed: " + failed], failed, called };
    }
    if (differences.length === 0 && content.calls !== undefined) {
        const found = await compiler.call(project, content.calls);
        called = found !== null;
        if (called) differences = found.failed === undefined ? compareCalls(content.calls, found.calls) : ["not emitted: " + found.failed];
    }
    return { result: differences.length === 0 ? "agrees" : "differs", differences, outcome, called };
}
