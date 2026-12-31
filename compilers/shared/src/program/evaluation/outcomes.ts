import { DeclaredSource } from "../../signatures/relations/declared-text.js";
import { TypeWriter, longestText } from "../../types/relations/type-text.js";
import { SelectedCall, StaticCalculation } from "../../types/rows/type-rows.js";
import { roleArgument, roleImplicitCopy } from "../../core/storage/origin.js";
import type { Request } from "../../types/rows/environments.js";
import type { PrivateGroup } from "./private.js";
import { Charge } from "../../diagnostics/charge.js";
import { issueCODE03, issueCONST02, issueCONST03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { budgetEvaluationBytes, budgetEvaluationFrames, budgetEvaluationSteps } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import { LimitIssue, Usage } from "../../diagnostics/refusal.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { declaredText } from "../../signatures/relations/declared-text.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Account, resourceFrames, resourceSteps, type Shortage } from "../../evaluate/state/account.js";
import { Machine } from "../../evaluate/state/machine.js";
import { Escaped, Prohibited, Refused, type Trail } from "../../evaluate/state/outcome.js";
import type { TrailId } from "../../evaluate/state/value.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { requestWidth } from "../../platform/input.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { EvaluationLimits } from "../../source/limits.js";
import type { Span } from "../../source/span.js";
import { kindAbsence } from "../../types/domains/domains.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { runningValue } from "../../typing/context/requests.js";

function usage(limits: EvaluationLimits, shortage: Shortage): Usage {
    const resource = shortage.resource;
    if (resource.same(resourceSteps)) {
        return new Usage(budgetEvaluationSteps, shortage.used, limits.steps);
    }
    if (resource.same(resourceFrames)) {
        return new Usage(budgetEvaluationFrames, shortage.used, limits.frames);
    }
    return new Usage(budgetEvaluationBytes, shortage.used, limits.bytes);
}

// Interpreter trails start with the failing operation. Source requests start with the outermost declaration.
function charge(syntax: Syntax, site: Span, machine: Machine, id: TrailId | null): Charge {
    let requests = createList<Span>();
    if (id === null || machine.trail(id).count() === 0) {
        return Charge.evaluation(site, requests, 0);
    }
    const trail = machine.trail(id);
    appendRow(requests, site);
    for (let i = trail.count(); i > 1; i -= 1) {
        appendRow(requests, syntax.span(trail.at(i - 1).node));
    }
    return Charge.evaluation(syntax.span(trail.at(0).node), requests, trail.count());
}

export function failure(
    syntax: Syntax,
    site: Span,
    trail: Trail,
    result: Prohibited | Escaped | null,
    requests: List<Span> | null,
): Finding {
    const depth: uint32 = requests === null ? 0 : rowCount(requests);
    const count = depth === 0 ? trail.count() - 1 : trail.count();
    let first = depth === 0 ? syntax.span(trail.at(count).node) : site;
    let primary = site;
    let rest = createList<Span>();
    if (requests !== null && depth !== 0) {
        primary = rowAt(requests, depth - 1);
        if (depth > 1) {
            first = rowAt(requests, depth - 2);
            for (let i = depth - 2; i > 0; i -= 1) {
                appendRow(rest, rowAt(requests, i - 1));
            }
            appendRow(rest, site);
        }
    }
    for (let i = count; i > 0; i -= 1) {
        const span = syntax.span(trail.at(i - 1).node);
        if (!span.key().language()) {
            appendRow(rest, span);
        }
    }
    if (is<Escaped>(result)) {
        return Finding.fault(primary, first, move(rest), result.fault.label, result.text);
    }
    const refused = result !== null && result.made ? issueCODE03 : issueCONST03;
    return Finding.traced(result === null ? issueCONST02 : refused, site, first, move(rest));
}

// The value of a constant is not the member that a test around the request leaves.
export function memberFailure(
    bindings: Bindings,
    headers: Headers,
    site: Span,
    machine: Machine,
    result: Prohibited,
): Finding | null {
    if (result.trail === null || result.member === null) {
        return null;
    }
    let text = createText();
    if (headers.types().kind(result.member).same(kindAbsence)) {
        appendText(text, "The tested value is null here.");
    } else {
        appendText(text, "The tested value is of the type ");
        appendText(text, declaredText(bindings, headers, result.member));
        appendText(text, " here.");
    }
    return Finding.hinted(
        issueCONST03,
        bindings.syntax().span(machine.trail(result.trail).at(0).node),
        site,
        finishText(text),
    );
}

// The missing runtime place is the cause. Its call has no frame yet.
export function argumentFailure(
    inputs: PrivateGroup,
    syntax: Syntax,
    site: Span,
    machine: Machine,
    result: Prohibited,
): Finding | null {
    if (result.trail === null) {
        return null;
    }
    const trail = machine.trail(result.trail);
    if (trail.count() !== 1) {
        return null;
    }
    const place = trail.at(0);
    if (!place.role.same(roleArgument) && !place.role.same(roleImplicitCopy)) {
        return null;
    }
    const caller = inputs.caller(place.node);
    if (caller === null) {
        return null;
    }
    let rest = createList<Span>();
    appendRow(rest, syntax.span(place.node));
    return Finding.compared(new Advice(issueCONST03, null, null, runningValue), site, syntax.span(caller), move(rest));
}

/** [lld] Consume a required answer at its use. A cached false is still a failure. */
export function acceptsAnswer(bindings: Bindings, headers: Headers, request: Request, reports: mut<Reports>): boolean {
    if (!request.requireTrue) {
        return true;
    }
    const types = headers.types();
    const answer = types.calculations.answer(request.term);
    const shape = types.at(request.term).shape;
    const related = bindings.syntax().span(request.node);
    if (answer !== null && is<StaticCalculation>(shape) && is<SelectedCall>(shape.operation)) {
        const value = types.staticValue(answer);
        if (!is<string>(value) && (value.booleanValue() ?? false)) {
            return true;
        }
        const source = new DeclaredSource(bindings, headers, null);
        let writer = new TypeWriter<DeclaredSource>(longestText, true);
        writer.text(source.nameOf(shape.operation.target));
        writer.text("(");
        for (let i: uint32 = 0; i < shape.operands.count; i += 1) {
            if (i !== 0) {
                writer.text(", ");
            }
            const term = types.argument(shape.operands, i);
            writer.type(source, types.calculations.answer(term) ?? term);
        }
        writer.text(") returned false");
        reports.report(Finding.hinted(issueCONST03, request.site, related, writer.result()));
    } else {
        reports.report(Finding.plain(issueCONST03, request.site, related));
    }
    return false;
}

export class Evaluations {
    account: Account;
    private readonly limits: EvaluationLimits;

    constructor(limits: EvaluationLimits) {
        this.limits = limits;
        this.account = new Account(limits.steps, limits.frames, limits.bytes);
    }

    failed(syntax: Syntax, site: Span, machine: Machine, result: Prohibited | Refused, reports: mut<Reports>): void {
        if (is<Refused>(result)) {
            const spent = usage(this.limits, result.shortage);
            const where = charge(syntax, site, machine, result.trail);
            reports.exhausted(LimitIssue.budget(move(spent), requestWidth(result.shortage.requested), move(where)));
            return;
        }
        const id = result.trail;
        if (id === null || machine.trail(id).count() === 0) {
            reports.report(Finding.plain(issueCONST03, site, null));
        } else {
            reports.report(failure(syntax, site, machine.trail(id), result, null));
        }
    }
}
