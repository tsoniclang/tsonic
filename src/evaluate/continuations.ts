import type { Action } from "../check/operations.js";
import type { NodeId } from "../model/ids.js";
import type { Span } from "../model/span.js";
import { type EvaluationFault, Finding, type Reports } from "../model/issues.js";
import type { mut, uint32 } from "../platform/core.js";
import { List } from "../platform/list.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { FailureOrigin, LanguageError } from "../types/value.js";
import type { Frame } from "./frame.js";
import type { Step } from "./release.js";

function inducing(syntax: Syntax, frame: Step, site: NodeId): Span | null {
    if ((frame.kind === "Expression" && frame.action.kind !== "ConstantRead" && frame.invocation === null) || frame.node.index() === site.index()) return null;
    return syntax.span(frame.node);
}

export function executionTrail(syntax: Syntax, stack: List<Step>, site: NodeId, reports: mut<Reports>): List<Span> | null {
    if (!reports.admitWork("constant", stack.count(), syntax.span(site))) return null;
    const execution = new List<Span>();
    for (let index: uint32 = 0; index < stack.count(); index += 1) {
        const span = inducing(syntax, stack.at(index), site);
        if (span !== null) execution.append(span);
    }
    return execution;
}

function origin(syntax: Syntax, primary: Span, site: NodeId, stack: List<Step>, reports: mut<Reports>): FailureOrigin | null {
    if (!reports.admitWork("constant", stack.count(), primary)) return null;
    const trail = new List<Span>();
    let first: Span | null = null;
    for (let position: uint32 = 0; position < stack.count(); position += 1) {
        const span = inducing(syntax, stack.at(position), site);
        if (span === null) continue;
        if (first === null) first = span;
        else trail.append(span);
    }
    if (first !== null) trail.append(syntax.span(site));
    const root = stack.count() === 0 ? null : stack.at(0);
    const instance = root?.kind === "Expression" ? root.instance : null;
    if (instance !== null) trail.append(instance.site);
    return new FailureOrigin(first ?? syntax.span(site), trail);
}

export function failure(syntax: Syntax, request: NodeId, site: NodeId, stack: List<Step>,
    cause: "CONST02" | "CONST03", reports: mut<Reports>): null {
    const primary = syntax.span(request);
    const trace = origin(syntax, primary, site, stack, reports);
    if (trace !== null) reports.report(Finding.constant(cause, primary, trace.first, trace.trail));
    return null;
}

export function propagate(syntax: Syntax, types: Types, request: NodeId, site: NodeId, stack: mut<List<Step>>,
    problem: LanguageError | EvaluationFault, reports: mut<Reports>): boolean {
    const primary = syntax.span(request);
    const previous = typeof problem === "string" ? null : problem.origin;
    const trace = previous ?? origin(syntax, primary, site, stack, reports);
    if (trace === null) return false;
    while (stack.count() !== 0) {
        const frame = stack.at(stack.count() - 1);
        const call = frame.invocation;
        if (frame.kind === "Expression" && (frame.action.kind === "Comptime" || frame.action.kind === "ConstantRead")) break;
        const running = call !== null && (frame.kind === "Release" || frame.running);
        const handle = running && call.failure() === null && call.protected();
        if (frame.kind === "Release" && !handle) break;
        if (handle || (frame.kind === "Expression" && (frame.temporaries !== null
            || (frame.action.kind === "Construct" && frame.running && frame.first !== null)))) {
            if (previous === null && !reports.admitEvaluationBytes(frame.site, 48 + trace.trail.count() * 16)) return false;
            const error = typeof problem === "string" ? new LanguageError(types.errorType(), problem, null) : problem;
            error.origin = trace;
            if (handle) call.raise(error);
            else if (frame.kind === "Expression") frame.pending = error;
            return true;
        }
        stack.pop();
    }
    const reason = typeof problem === "string" ? problem : problem.reason;
    reports.report(Finding.constant("CONST04", primary, trace.first, trace.trail, reason));
    return false;
}

function replacement(action: Action): boolean {
    return action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite" || action.kind === "InitializeLocal"
        || action.kind === "ReplaceParameter" || action.kind === "ConditionalParameterWrite" || action.kind === "InitializeParameter";
}

export function captured(syntax: Syntax, stack: mut<List<Step>>, frame: mut<Frame>, reports: mut<Reports>): boolean {
    const cells = frame.environment?.captures;
    if (cells === null || cells === undefined) return true;
    const site = replacement(frame.action) ? syntax.ungroup(syntax.child(frame.node, 0)) : frame.node;
    const slot = cells.plan.position(site);
    if (slot === null) return true;
    if (!reports.admitEvaluationBytes(frame.site, 16)) return false;
    let depth: uint32 = cells.plan.at(slot).depth;
    while (depth !== 0) {
        const parent = stack.at(stack.count() - 2);
        if (parent.kind === "Release") throw new Error("Capture spans an invocation");
        if (!reports.admitOperation(parent.site)) return false;
        if (parent.action.kind !== "Group") {
            if (parent.action.kind !== "IndexRead" && parent.action.kind !== "IndexCopy" && parent.action.kind !== "IndexPlace"
                && parent.action.kind !== "FieldRead" && parent.action.kind !== "FieldCopy" && parent.action.kind !== "FieldPlace") {
                throw new Error("Crossed capture prefix");
            }
            depth -= 1;
        }
        stack.pop();
        frame = parent;
    }
    if (replacement(frame.action)) frame.cell = cells.address(slot);
    else frame.captured = cells.address(slot);
    return true;
}
