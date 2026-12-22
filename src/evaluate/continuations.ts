import { chargeConstant } from "../diagnostics/charges.js";
import { issueCONST04, type EvaluationFailureCode } from "../diagnostics/codes.js";
import type { BodyBuilder } from "../check/contexts.js";
import { actComptime, actConditionalLocalWrite, actConditionalParameterWrite, actConstantRead, actFieldCopy,
    actFieldPlace, actFieldRead, actGroup, actIndexCopy, actIndexPlace, actIndexRead, actInitializeLocal,
    actInitializeParameter, actReplaceLocal, actReplaceParameter, type ActionKind } from "../check/action-kinds.js";
import { type NodeId } from "../base/ids.js";
import type { EvaluationSite } from "../diagnostics/trail.js";
import type { Span } from "../source/span.js";
import type { EvaluationFault } from "../platform/vocabulary.js";
import { faultBounds, faultConversionRange, faultOverflow, faultShiftRange,
    faultThrow, faultZeroDivisor, type Fault } from "../model/operators.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, type List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { FailureOrigin, LanguageError } from "../types/value.js";
import type { Steps } from "./release.js";
import type { Calls } from "./slots.js";

export function executionTrail(syntax: Syntax, stack: Steps, site: NodeId, reports: mut<Reports>): List<Span> | null {
    if (!reports.admitWork(chargeConstant, stack.count(), syntax.span(site))) return null;
    let execution = createList<Span>();
    stack.collect(syntax, site, execution, false);
    return move(execution);
}

function origin(syntax: Syntax, primary: Span, site: NodeId, stack: Steps, reports: mut<Reports>): FailureOrigin | null {
    if (!reports.admitWork(chargeConstant, stack.count(), primary)) return null;
    let trail = createList<Span>();
    const first = stack.collect(syntax, site, trail, true);
    if (first !== null) appendRow(trail, syntax.span(site));
    return new FailureOrigin(first ?? syntax.span(site), move(trail));
}

export function failure(syntax: Syntax, request: NodeId, site: NodeId, stack: Steps,
    cause: EvaluationFailureCode, reports: mut<Reports>): null {
    const primary = syntax.span(request);
    const trace = origin(syntax, primary, site, stack, reports);
    if (trace !== null) {
        const first = trace.first;
        reports.report(Finding.constant(cause.evaluationFailure, primary, first, move(trace).takeTrail(), null));
    }
    return null;
}

export function propagate(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<Steps>,
    calls: mut<Calls>, temporaries: uint32, problem: owned<LanguageError>, reports: mut<Reports>): boolean {
    const reason = problem.reason;
    return unwind(syntax, types, request, site, stack, calls, temporaries, reason, problem, reports);
}

export function propagateFault(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<Steps>,
    calls: mut<Calls>, temporaries: uint32, reason: Fault, reports: mut<Reports>): boolean {
    return unwind(syntax, types, request, site, stack, calls, temporaries, reason, null, reports);
}

function unwind(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<Steps>,
    calls: mut<Calls>, temporaries: uint32, reason: Fault, problem: owned<LanguageError | null>, reports: mut<Reports>): boolean {
    const primary = syntax.span(request);
    const previous = problem === null ? null : problem.origin;
    const fresh = previous === null ? origin(syntax, primary, site, stack, reports) : null;
    if (previous === null && fresh === null) return false;
    while (stack.count() !== 0) {
        const releasing = stack.releasing();
        let handle: boolean;
        let originSite: EvaluationSite;
        if (releasing) {
            const task = stack.currentCleanup();
            if (task.invocation === null || task.invocation.failed() || !task.invocation.protected()) break;
            handle = true;
            originSite = task.site;
        } else {
            const frame = stack.current();
            if (frame.role.same(actComptime) || frame.role.same(actConstantRead)) break;
            handle = frame.running && frame.invocation !== null && !frame.invocation.failed() && frame.invocation.protected();
            if (!handle && !frame.hasTemporaries(temporaries) && !frame.pendingConstruction(calls)) {
                stack.pop(calls);
                continue;
            }
            originSite = frame.site;
        }
        let error: LanguageError;
        if (problem !== null && problem.origin !== null) error = problem;
        else {
            if (fresh === null) throw new Error("Missing first failure");
            if (!reports.admitEvaluationBytes(originSite, 48 + fresh.count() * 16)) return false;
            const id = calls.retainFailure(move(fresh));
            error = problem === null ? new LanguageError(types.errorType(), reason, null, id)
                : new LanguageError(problem.type, reason, problem.text, id);
        }
        if (handle) stack.raise(error);
        else stack.edit().deferFailure(error);
        return true;
    }
    if (previous !== null) return escaped(primary, calls.takeFailure(previous), reason, reports);
    if (fresh === null) throw new Error("Missing escaping failure");
    return escaped(primary, move(fresh), reason, reports);
}

function faultName(fault: Fault): EvaluationFault {
    if (fault.same(faultOverflow)) return "Overflow";
    if (fault.same(faultZeroDivisor)) return "ZeroDivisor";
    if (fault.same(faultShiftRange)) return "ShiftRange";
    if (fault.same(faultConversionRange)) return "ConversionRange";
    if (fault.same(faultBounds)) return "Bounds";
    if (fault.same(faultThrow)) return "Throw";
    throw new Error("Unknown evaluation fault");
}

function escaped(primary: Span, trace: owned<FailureOrigin>, reason: Fault, reports: mut<Reports>): boolean {
    const first = trace.first;
    reports.report(Finding.constant(issueCONST04, primary, first, move(trace).takeTrail(), faultName(reason)));
    return false;
}

function replacement(role: ActionKind): boolean {
    return role.same(actReplaceLocal) || role.same(actConditionalLocalWrite) || role.same(actInitializeLocal)
        || role.same(actReplaceParameter) || role.same(actConditionalParameterWrite) || role.same(actInitializeParameter);
}

export function captured(syntax: Syntax, builder: BodyBuilder, stack: mut<Steps>,
    calls: mut<Calls>, reports: mut<Reports>): boolean {
    const frame = stack.current();
    const key = frame.environment === null ? null : calls.at(frame.environment).captures;
    if (key === null) return true;
    if (calls.captures === null) throw new Error("Missing capture storage");
    const plan = builder.capturePlan(calls.captures.site(key));
    const site = replacement(frame.role) ? syntax.ungroup(syntax.child(frame.node, 0)) : frame.node;
    const slot = plan.position(site);
    if (slot === null) return true;
    if (!reports.admitEvaluationBytes(frame.site, 16)) return false;
    let depth: uint32 = plan.at(slot).depth;
    const address = calls.captures.address(key, slot);
    while (depth !== 0) {
        const parent = stack.parent();
        if (!reports.admitOperation(parent.site)) return false;
        if (!parent.role.same(actGroup)) {
            if (!parent.role.same(actIndexRead) && !parent.role.same(actIndexCopy) && !parent.role.same(actIndexPlace)
                && !parent.role.same(actFieldRead) && !parent.role.same(actFieldCopy) && !parent.role.same(actFieldPlace)) {
                throw new Error("Crossed capture prefix");
            }
            depth -= 1;
        }
        stack.pop(calls);
    }
    let current = stack.edit();
    if (replacement(current.role)) current.cell = address;
    else current.captured = address;
    return true;
}
