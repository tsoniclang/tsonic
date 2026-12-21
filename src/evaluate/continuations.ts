import type { BodyBuilder } from "../check/contexts.js";
import type { Action } from "../check/operations.js";
import type { NodeId } from "../model/ids.js";
import type { Span } from "../model/span.js";
import { type EvaluationFault, Finding, type Reports } from "../model/issues.js";
import type { NumericFault } from "../model/operators.js";
import { Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import { editLast } from "../platform/stack.js";
import type { Syntax } from "../syntax/tree.js";
import type { Types } from "../types/formation.js";
import { FailureOrigin, LanguageError } from "../types/value.js";
import type { Functions } from "./functions.js";
import { popStep, type Step } from "./release.js";
import type { Calls } from "./slots.js";

function inducing(syntax: Syntax, frame: Step, site: NodeId): Span | null {
    if ((frame.kind === "Expression" && frame.action.kind !== "ConstantRead" && frame.invocation === null) || frame.node.index() === site.index()) return null;
    return syntax.span(frame.node);
}

export function executionTrail(syntax: Syntax, stack: List<Step>, site: NodeId, reports: mut<Reports>): List<Span> | null {
    if (!reports.admitWork("constant", rowCount(stack), syntax.span(site))) return null;
    let execution = createList<Span>();
    for (let index: uint32 = 0; index < rowCount(stack); index += 1) {
        const span = inducing(syntax, rowAt(stack, index), site);
        if (span !== null) appendRow(execution, span);
    }
    return execution;
}

function origin(syntax: Syntax, primary: Span, site: NodeId, stack: List<Step>, reports: mut<Reports>): FailureOrigin | null {
    if (!reports.admitWork("constant", rowCount(stack), primary)) return null;
    let trail = createList<Span>();
    let first: Span | null = null;
    for (let position: uint32 = 0; position < rowCount(stack); position += 1) {
        const span = inducing(syntax, rowAt(stack, position), site);
        if (span === null) continue;
        if (first === null) first = span;
        else appendRow(trail, span);
    }
    if (first !== null) appendRow(trail, syntax.span(site));
    return new FailureOrigin(first ?? syntax.span(site), trail);
}

export function failure(syntax: Syntax, request: NodeId, site: NodeId, stack: List<Step>,
    cause: "CONST02" | "CONST03", reports: mut<Reports>): null {
    const primary = syntax.span(request);
    const trace = origin(syntax, primary, site, stack, reports);
    if (trace !== null) reports.report(Finding.constant(cause, primary, trace.first, trace.trail, null));
    return null;
}

export function propagate(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<List<Step>>,
    calls: mut<Calls>, temporaries: uint32, problem: owned<LanguageError>, reports: mut<Reports>): boolean {
    const reason = problem.reason;
    return unwind(syntax, types, request, site, stack, calls, temporaries, reason, problem, reports);
}

export function propagateFault(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<List<Step>>,
    calls: mut<Calls>, temporaries: uint32, reason: NumericFault | "Bounds", reports: mut<Reports>): boolean {
    return unwind(syntax, types, request, site, stack, calls, temporaries, reason, null, reports);
}

function unwind(syntax: Syntax, types: mut<Types>, request: NodeId, site: NodeId, stack: mut<List<Step>>,
    calls: mut<Calls>, temporaries: uint32, reason: EvaluationFault, problem: owned<LanguageError | null>, reports: mut<Reports>): boolean {
    const primary = syntax.span(request);
    const previous = problem === null ? null : problem.origin;
    const trace = previous ?? origin(syntax, primary, site, stack, reports);
    if (trace === null) return false;
    while (rowCount(stack) !== 0) {
        let frame = editLast(stack);
        if (frame.kind === "Expression" && (frame.action.kind === "Comptime" || frame.action.kind === "ConstantRead")) break;
        const running = frame.kind === "Release" || frame.running;
        const handle = running && frame.invocation !== null && !frame.invocation.failed() && frame.invocation.protected();
        if (frame.kind === "Release" && !handle) break;
        if (handle || (frame.kind === "Expression" && (frame.hasTemporaries(temporaries)
            || (frame.action.kind === "Construct" && frame.running && frame.first !== null)))) {
            if (previous === null && !reports.admitEvaluationBytes(frame.site, 48 + rowCount(trace.trail) * 16)) return false;
            let error = problem === null ? new LanguageError(types.errorType(), reason, null) : problem;
            if (previous === null) error.origin = trace;
            if (handle && frame.invocation !== null) frame.invocation.raise(error);
            else if (frame.kind === "Expression") frame.pending = error;
            return true;
        }
        popStep(stack, calls);
    }
    reports.report(Finding.constant("CONST04", primary, trace.first, trace.trail, reason));
    return false;
}

function replacement(action: Action): boolean {
    return action.kind === "ReplaceLocal" || action.kind === "ConditionalLocalWrite" || action.kind === "InitializeLocal"
        || action.kind === "ReplaceParameter" || action.kind === "ConditionalParameterWrite" || action.kind === "InitializeParameter";
}

export function captured(syntax: Syntax, builder: BodyBuilder, functions: Functions | null, stack: mut<List<Step>>,
    calls: mut<Calls>, reports: mut<Reports>): boolean {
    const frame = rowAt(stack, rowCount(stack) - 1);
    if (frame.kind !== "Expression") throw new Error("Expected capture expression");
    const key = frame.environment === null ? null : calls.at(frame.environment).captures;
    if (key === null) return true;
    if (functions === null || functions.captures === null) throw new Error("Missing capture storage");
    const plan = functions.captures.plan(builder, key);
    const site = replacement(frame.action) ? syntax.ungroup(syntax.child(frame.node, 0)) : frame.node;
    const slot = plan.position(site);
    if (slot === null) return true;
    if (!reports.admitEvaluationBytes(frame.site, 16)) return false;
    let depth: uint32 = plan.at(slot).depth;
    const address = functions.captures.address(key, slot);
    while (depth !== 0) {
        const parent = rowAt(stack, rowCount(stack) - 2);
        if (parent.kind === "Release") throw new Error("Capture spans an invocation");
        if (!reports.admitOperation(parent.site)) return false;
        if (parent.action.kind !== "Group") {
            if (parent.action.kind !== "IndexRead" && parent.action.kind !== "IndexCopy" && parent.action.kind !== "IndexPlace"
                && parent.action.kind !== "FieldRead" && parent.action.kind !== "FieldCopy" && parent.action.kind !== "FieldPlace") {
                throw new Error("Crossed capture prefix");
            }
            depth -= 1;
        }
        popStep(stack, calls);
    }
    let current = editLast(stack);
    if (current.kind !== "Expression") throw new Error("Expected capture destination");
    if (replacement(current.action)) current.cell = address;
    else current.captured = address;
    return true;
}
