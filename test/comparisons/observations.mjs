import { readCases } from "../cases/read.mjs";
import { compare, compareCalls } from "../cases/comparison/compare.mjs";
import { caseProject } from "./cases.mjs";

function answers(calls, runs) {
    const lines = runs[0].output.trimEnd().split("\n");
    if (lines.length !== calls.length) return "expected " + calls.length + " results, got " + lines.length;
    try {
        return compareCalls(calls, lines.map(line => JSON.parse(line)))[0] ?? null;
    } catch {
        return "the calls did not print one JSON result per line";
    }
}

export function observed(content, clients = {}) {
    const project = caseProject(content);
    const checkRuns = project.runs.length === 0 ? undefined : runs => answers(content.calls, runs);
    for (const [name, source] of Object.entries(clients)) {
        project.files[name] = source;
        project.runs.push({ arguments: [name] });
    }
    return {
        ...project,
        checkOutcome: outcome => compare(project, content, outcome)[0] ?? null,
        checkRuns,
    };
}

export async function cases() {
    return new Map((await readCases()).map(({ name, content }) => ["cases/" + name, () => observed(content)]));
}
