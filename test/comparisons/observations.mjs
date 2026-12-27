import { readCases } from "../cases/read.mjs";
import { compare, compareCalls } from "../cases/comparison/compare.mjs";
import { caseProject } from "./cases.mjs";

function observation(project, content, row) {
    const differences = compare(project, content, row.outcome);
    if (differences.length > 0) return differences[0];
    if (content.calls === undefined) return null;
    const lines = row.runs[0].output.trimEnd().split("\n");
    if (lines.length !== content.calls.length) return "expected " + content.calls.length + " results, got " + lines.length;
    try {
        return compareCalls(content.calls, lines.map(line => JSON.parse(line)))[0] ?? null;
    } catch {
        return "the calls did not print one JSON result per line";
    }
}

export function observed(content, clients = {}) {
    const project = caseProject(content);
    for (const [name, source] of Object.entries(clients)) {
        project.files[name] = source;
        project.runs.push({ arguments: [name] });
    }
    return { ...project, observe: row => observation(project, content, row) };
}

export async function cases() {
    return new Map((await readCases()).map(({ name, content }) => ["cases/" + name, () => observed(content)]));
}
