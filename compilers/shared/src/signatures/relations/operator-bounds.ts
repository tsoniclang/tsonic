import type { DiagnosticCode } from "../../diagnostics/detail.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { NumericOperator } from "../../syntax/tokens/operators.js";
import type { OperatorBound } from "../../types/formation/bounds.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { OperatorEvidence } from "../contracts/contracts.js";
import type { Headers } from "../contracts/completed.js";
import { Application, type ConstructorUse } from "../inputs/kinds.js";
import { chargeConformance } from "../../diagnostics/dimensions.js";
import { issueBOUND01, issueSEND01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import { typeParameters } from "../../names/bindings/inputs.js";
import { is, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, popRow, rowCount, rowAt } from "../../platform/list.js";
import { kindWildcard } from "../../types/domains/domains.js";
import { Filled, permitsValue, ThreadInput } from "../contracts/applications.js";
import { meetsShape } from "./shape-bounds.js";

// One ordered operation and the candidates still to try. An inner operation must
// select its own unique candidate before its result can satisfy the parent.
class OperatorTrial {
    readonly operator: NumericOperator;
    readonly left: TypeId;
    readonly right: TypeId;
    readonly expected: TypeId | null;
    readonly mark: uint32;
    candidates: List<OperatorEvidence>;
    needs: List<OperatorBound>;
    attempt: uint32;
    pending: OperatorEvidence | null;
    chosen: OperatorEvidence | null;

    constructor(
        operator: NumericOperator,
        left: TypeId,
        right: TypeId,
        expected: TypeId | null,
        mark: uint32,
        candidates: owned<List<OperatorEvidence>>,
    ) {
        this.operator = operator;
        this.left = left;
        this.right = right;
        this.expected = expected;
        this.mark = mark;
        this.candidates = move(candidates);
        this.needs = createList<OperatorBound>();
        this.attempt = mark;
        this.pending = null;
        this.chosen = null;
    }

    asks(bound: OperatorBound): boolean {
        return (
            this.operator.same(bound.requirement.operator) && this.left.same(bound.left) && this.right.same(bound.right)
        );
    }

    reject(this: mut<OperatorTrial>): void {
        this.pending = null;
        while (rowCount(this.needs) !== 0) {
            popRow(this.needs);
        }
    }
}

function active(stack: List<OperatorTrial>, bound: OperatorBound): boolean {
    for (let i: uint32 = 0; i < rowCount(stack); i += 1) {
        if (rowAt(stack, i).asks(bound)) {
            return true;
        }
    }
    return false;
}

export function checkOperators(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    for (let index: uint32 = 0; ; index += 1) {
        const bound = headers.operatorClaim(index);
        if (bound === null) {
            return true;
        }
        const site = bindings.syntax().span(bound.requirement.site);
        if (!proves(bindings, headers, bound, site, reports)) {
            if (reports.stopped() || !reports.report(Finding.plain(issueBOUND01, site, null))) {
                return false;
            }
        }
    }
}

function proves(
    bindings: Bindings,
    headers: mut<Headers>,
    bound: OperatorBound,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const evidence = selectOperator(
        bindings,
        headers,
        bound.requirement.operator,
        bound.left,
        bound.right,
        site,
        reports,
    );
    return evidence !== null && evidence.result.same(bound.result);
}

// The non-operator part of a filled parameter, shared by type constructors and
// inferred static methods. Operator requirements are checked on the work list.
function argumentError(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): DiagnosticCode | null {
    if (!permitsValue(headers.types(), filled.parameter, filled.actual, reports, site)) {
        return issueBOUND01;
    }
    const input = new ThreadInput(filled.actual, site);
    if (!headers.permitsThreads(bindings.syntax(), filled.parameter, input, reports)) {
        return issueSEND01;
    }
    if (headers.missingInterface(filled, site, reports) !== null || reports.stopped()) {
        return issueBOUND01;
    }
    return meetsShape(bindings, headers, filled, site, reports) ? null : issueBOUND01;
}

export function unmet(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): DiagnosticCode | null {
    const issue = argumentError(bindings, headers, filled, site, reports);
    if (issue !== null) {
        return issue;
    }
    return missingOperator(bindings, headers, filled, site, reports) === null && !reports.stopped()
        ? null
        : issueBOUND01;
}

// A nested application appends its requirements to the pending candidate.
// A written application checks the same requirements directly.
function obligations(
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    pending: mut<List<OperatorBound>>,
    reports: mut<Reports>,
): NodeId | null {
    const variable = headers.editTypes().parameter(filled.parameter.declaration, filled.parameter.position);
    for (let index: uint32 = 0; ; index += 1) {
        const bound = headers.types().bounds.operatorAt(variable, index);
        if (bound === null) {
            return null;
        }
        const applied = headers.applyBound(bound, filled, site, reports);
        if (applied === null) {
            return bound.requirement.site;
        }
        appendRow(pending, applied);
    }
}

function missingOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    const variable = headers.editTypes().parameter(filled.parameter.declaration, filled.parameter.position);
    if (headers.types().bounds.operatorAt(variable, 0) === null) {
        return null;
    }
    let requirements = createList<OperatorBound>();
    const missing = obligations(headers, filled, site, requirements, reports);
    if (missing !== null) {
        return missing;
    }
    for (let i: uint32 = 0; i < rowCount(requirements); i += 1) {
        const bound: OperatorBound = rowAt(requirements, i);
        if (!proves(bindings, headers, bound, site, reports)) {
            return bound.requirement.site;
        }
    }
    return null;
}

function applicable(
    bindings: Bindings,
    headers: mut<Headers>,
    evidence: OperatorEvidence,
    needs: mut<List<OperatorBound>>,
    site: Span,
    reports: mut<Reports>,
): boolean {
    const scope = evidence.scope;
    if (scope === null) {
        return true;
    }
    for (let i: uint32 = 0; i < scope.count; i += 1) {
        const filled = Filled.at(headers.types(), scope, null, i);
        if (
            argumentError(bindings, headers, filled, site, reports) !== null ||
            obligations(headers, filled, site, needs, reports) !== null
        ) {
            return false;
        }
    }
    return true;
}

export function selectOperator(
    bindings: Bindings,
    headers: mut<Headers>,
    operator: NumericOperator,
    left: TypeId,
    right: TypeId,
    site: Span,
    reports: mut<Reports>,
): OperatorEvidence | null {
    const initial = headers.operatorMatches(bindings, operator, left, right, site, reports);
    let current = new OperatorTrial(operator, left, right, null, headers.claimMark(), move(initial));
    let stack = createList<OperatorTrial>();
    while (!reports.stopped()) {
        if (rowCount(current.needs) !== 0) {
            const need = popRow(current.needs);
            if (!reports.admitWork(chargeConformance, rowCount(stack) + 1, site)) {
                return null;
            }
            if (current.asks(need) || active(stack, need)) {
                headers.rewindClaims(current.attempt);
                current.reject();
                continue;
            }
            const op = need.requirement.operator;
            const choices = headers.operatorMatches(bindings, op, need.left, need.right, site, reports);
            appendRow(stack, move(current));
            current = new OperatorTrial(op, need.left, need.right, need.result, headers.claimMark(), move(choices));
            continue;
        }
        const ambiguous = current.pending !== null && current.chosen !== null;
        if (!ambiguous && current.pending !== null) {
            current.chosen = current.pending;
            current.pending = null;
        }
        if (!ambiguous && rowCount(current.candidates) !== 0) {
            current.attempt = headers.claimMark();
            const choice = popRow(current.candidates);
            if (applicable(bindings, headers, choice, current.needs, site, reports)) {
                current.pending = choice;
            } else {
                headers.rewindClaims(current.attempt);
                current.reject();
            }
            continue;
        }
        const expected = current.expected;
        const chosen = current.chosen;
        const valid = !ambiguous && chosen !== null && (expected === null || chosen.result.same(expected));
        if (!valid) {
            headers.rewindClaims(current.mark);
        }
        if (rowCount(stack) === 0) {
            return valid ? chosen : null;
        }
        current = popRow(stack);
        if (!valid) {
            headers.rewindClaims(current.attempt);
            current.reject();
        }
    }
    return null;
}

// The first operator or interface in the bounds that the type does not implement.
export function missingBound(
    bindings: Bindings,
    headers: mut<Headers>,
    filled: Filled,
    site: Span,
    reports: mut<Reports>,
): NodeId | null {
    const missing = missingOperator(bindings, headers, filled, site, reports);
    return missing ?? headers.missingInterface(filled, site, reports);
}

// The applications that are written in declarations and in bodies. False if the work is refused or no finding is taken any more.
export function checkWrittenBounds(
    bindings: Bindings,
    headers: mut<Headers>,
    applications: List<Application | ConstructorUse>,
    reports: mut<Reports>,
): boolean {
    const syntax = bindings.syntax();
    for (let index: uint32 = 0; index < rowCount(applications); index += 1) {
        const application = rowAt(applications, index);
        if (!is<Application>(application)) {
            continue;
        }
        const owner = application.owner;
        const target = application.target;
        const parameters = typeParameters(syntax, syntax.definition(owner.position));
        const count = application.last(syntax);
        if (!reports.admitWork(chargeConformance, count, syntax.span(target))) {
            return false;
        }
        const actuals = headers.actuals(syntax, application, reports);
        if (reports.stopped()) {
            return false;
        }
        if (parameters === null || actuals === null) {
            continue;
        }
        const scope = headers.editTypes().environment(owner, actuals, null);
        for (let slot = application.first(); slot < count; slot += 1) {
            const site = syntax.span(application.site(syntax, slot));
            if (headers.types().kind(actuals.at(slot)).same(kindWildcard)) {
                continue;
            }
            const filled = Filled.at(headers.types(), scope, null, slot);
            const missing = missingOperator(bindings, headers, filled, site, reports);
            if (
                reports.stopped() ||
                (missing !== null && !reports.report(Finding.plain(issueBOUND01, site, syntax.span(missing))))
            ) {
                return false;
            }
            if (meetsShape(bindings, headers, filled, site, reports)) {
                continue;
            }
            if (
                reports.stopped() ||
                !reports.report(Finding.plain(issueBOUND01, site, syntax.span(syntax.child(parameters, slot))))
            ) {
                return false;
            }
        }
    }
    return true;
}
