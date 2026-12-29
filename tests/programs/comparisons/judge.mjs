// The worker reports what happened. Only the project owns the answers.
function difference({ runs, checkOutcome, checkRuns }, row) {
    if (!row) {
        return "missing result";
    }
    if (row.failed !== undefined) {
        return row.failed;
    }
    if (!row.outcome) {
        return "missing compiler outcome";
    }
    if (Object.keys(row.outcome).length !== 1) {
        return "expected one compiler outcome";
    }
    if (checkOutcome) {
        const problem = checkOutcome(row.outcome);
        if (problem !== null) {
            return problem;
        }
    } else if (row.outcome.accepted === undefined) {
        return "expected acceptance, got " + JSON.stringify(row.outcome);
    }
    if (row.refused !== undefined) {
        return row.refused + " " + row.message;
    }
    if (row.outcome.accepted === undefined) {
        if (row.output || row.runs?.length) {
            return "unexpected output";
        }
        return null;
    }
    if (runs.length && !row.output) {
        return "missing output";
    }
    if ((row.runs?.length ?? 0) !== runs.length) {
        return "expected " + runs.length + " client results";
    }
    for (const [i, result] of (row.runs ?? []).entries()) {
        if (result?.status !== 0) {
            return "client " + (i + 1) + " failed: " + (result?.error ?? result?.status ?? "no result");
        }
    }
    return checkRuns ? checkRuns(row.runs) : null;
}

export function judge(project, row) {
    let text;
    try {
        text = difference(project, row);
    } catch (error) {
        text = error.message;
    }
    return { name: project.name, current: row, result: text === null ? "agree" : "differ", text };
}
