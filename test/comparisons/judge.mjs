// The worker reports what happened. Only the project owns the answers.
function difference({ runs, observe }, row) {
    if (!row) return "missing result";
    if (row.failed !== undefined) return row.failed;
    if (!row.outcome) return "missing compiler outcome";
    if (Object.keys(row.outcome).length !== 1) return "expected one compiler outcome";
    if (row.refused !== undefined) return row.refused + " " + row.message;
    if (row.outcome.accepted === undefined) {
        if (row.output || row.runs?.length) return "unexpected output";
        return observe ? observe(row) : "expected acceptance, got " + JSON.stringify(row.outcome);
    }
    if (runs.length && !row.output) return "missing output";
    if ((row.runs?.length ?? 0) !== runs.length) return "expected " + runs.length + " client results";
    for (const [i, result] of (row.runs ?? []).entries()) {
        if (result?.status !== 0) return "client " + (i + 1) + " failed: " + (result?.error ?? result?.status ?? "no result");
    }
    return observe ? observe(row) : null;
}

export function judge(project, row) {
    let text;
    try { text = difference(project, row); }
    catch (error) { text = error.message; }
    return { name: project.name, current: row, result: text === null ? "agree" : "differ", text };
}
