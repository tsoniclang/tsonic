import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { rowAt, rowCount } from "../../platform/list.js";
import { Filled } from "../contracts/applications.js";
import type { Headers } from "../contracts/completed.js";
import type { OperatorEvidence, OperatorUse } from "../contracts/contracts.js";
import { missingBound } from "./conditions.js";

function applicable(
    bindings: Bindings,
    headers: mut<Headers>,
    use: OperatorUse,
    evidence: OperatorEvidence,
    reports: mut<Reports>,
): boolean {
    const scope = evidence.scope;
    if (scope === null) {
        return true;
    }
    for (let i: uint32 = 0; i < scope.count; i += 1) {
        const filled = Filled.at(headers.types(), scope, null, i);
        if (missingBound(bindings, headers, filled, use.site, reports) !== null) {
            return false;
        }
    }
    return !reports.stopped();
}

// A rejected candidate contributes no thread obligations. A second
// success is ambiguous even when only one result would fit the context.
export function selectOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    use: OperatorUse,
    reports: mut<Reports>,
): OperatorEvidence | null {
    const candidates = headers.operatorCandidates(bindings, use, reports);
    const initial = headers.claimMark();
    let chosen: OperatorEvidence | null = null;
    for (let i: uint32 = 0; i < rowCount(candidates); i += 1) {
        const candidate: OperatorEvidence = rowAt(candidates, i);
        const attempt = headers.claimMark();
        if (!applicable(bindings, headers, use, candidate, reports)) {
            headers.rewindClaims(attempt);
            if (reports.stopped()) {
                break;
            }
            continue;
        }
        if (chosen !== null) {
            headers.rewindClaims(initial);
            return null;
        }
        chosen = candidate;
    }
    if (reports.stopped()) {
        headers.rewindClaims(initial);
        return null;
    }
    return chosen;
}
