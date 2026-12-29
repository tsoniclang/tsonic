import { compare, compareCalls } from "./compare.mjs";
import { cut } from "./limits.mjs";
import { projectOf } from "../read.mjs";

// Only arguments and public names cross the adapter boundary.
export function requests(calls) {
    return calls.map(({ call, with: args }) => (args === undefined ? { call } : { call, with: args }));
}

function checked(compiler, project, content, outcome) {
    const differences = compare(project, content, outcome);
    for (const dimension of content.cuts ?? []) {
        differences.push(...cut(compiler.check, project, dimension, outcome));
    }
    return differences;
}

// The findings of a case, without its calls.
export function found(compiler, content) {
    const project = projectOf(content);
    try {
        const { outcome, program } = compiler.prepare
            ? compiler.prepare(project)
            : { outcome: compiler.check(project) };
        return { project, outcome, program, differences: checked(compiler, project, content, outcome) };
    } catch (error) {
        const failed = error instanceof Error ? error.stack.split("\n").slice(0, 2).join(" ") : String(error);
        return { project, differences: ["failed: " + failed], failed };
    }
}

// `result` is "agrees" or "differs". `failed` is the text of an internal error of the compiler. `called` says whether the calls ran.
export async function judge(compiler, content) {
    let called = false;
    const { project, outcome, program, differences: findings, failed } = found(compiler, content);
    if (failed !== undefined) {
        return { result: "differs", differences: findings, failed, called };
    }
    let differences = findings;
    if (differences.length === 0 && content.calls !== undefined) {
        const results = await compiler.call(project, requests(content.calls), program);
        called = results !== null;
        if (called) {
            differences =
                results.failed === undefined
                    ? compareCalls(content.calls, results.calls)
                    : ["not emitted: " + results.failed];
        }
    }
    return { result: differences.length === 0 ? "agrees" : "differs", differences, outcome, called };
}
