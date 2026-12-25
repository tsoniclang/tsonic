import { compare, compareCalls } from "../cases/comparison/compare.mjs";
import { caseProject } from "./cases.mjs";

// Two compilers can make the same mistake. Check the current result against the case as well.
function observation(project, content, row) {
    if (row.failed !== undefined) return row.failed;
    const differences = compare(project, content, row.outcome);
    if (differences.length > 0) return differences[0];
    if (project.runs.length === 0) return null;
    if (row.runs?.length !== project.runs.length) return row.message ?? "the client did not run";
    for (const [i, run] of row.runs.entries()) {
        if (run.status !== 0) return "client " + (i + 1) + " failed: " + (run.error ?? run.status);
    }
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
