import { legacyArgument, legacyArrowBody, legacyBody, legacyCatchBody, legacyFinallyBody,
    legacyFunctionModifier, legacyKind, legacyTryBody, legacyUngroup, formArrow, formConst,
    formExternalFunction, formRequirement } from "../syntax/legacy.js";
import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { chargeFlow } from "../diagnostics/dimensions.js";
import { issueARROW02, issueDROP03, issueFINISH02, issueLOAN02, issueMOVE02 } from "../diagnostics/codes.js";
import { numeric } from "../model/type-kinds.js";
import { convertTruncateOrFault } from "../model/core.js";
import { actArithmetic, actAwait, actClosure, actCompound, actConstruct, actConvert, actExplicitCopy, actExplicitMove,
    actExternalCall, actExternalValue, actFunctionValue, actIndexCopy, actIndexPlace, actIndexRead, actLocalCopy,
    actLocalRead, actMethodCall, actMoveClosure, actOperatorCall, actOperatorUpdate, actResourceCall, actSourceCall,
    actThrow, actTry, actValueCall } from "./action-kinds.js";
import { type NodeList } from "../syntax/node.js";
import { ScalarFacts } from "../evaluate/constants.js";
import { type NodeId, type Node } from "../syntax/node.js";
import type { Headers } from "../signatures/headers.js";
import { Finding } from "../diagnostics/finding.js";
import { type Reports } from "../diagnostics/reports.js";
import { shift, opDivide, opRemainder, opShiftRight } from "../syntax/operators.js";
import { modeChecked, modeIEEE } from "../model/operators.js";
import type { Span } from "../source/span.js";
import { move, Error, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import { PairIndex } from "../base/pair-index.js";
import type { Syntax } from "../syntax/tree.js";
import { compareWide, negateWide, signedWide, wideInteger, wideWord } from "../platform/wide.js";
import { signedInteger, widthOf } from "../types/numbers.js";
import type { BodyBuilder } from "./contexts.js";
import { resourceLock } from "./storage-actions.js";
import type { Action } from "./action-columns.js";
import type { Actions } from "./operations.js";

class Effect implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 2) throw new Error("Unknown failure effect");
        this.code = code;
    }

    direct(): boolean { return this.code === 0; }
    invokes(): boolean { return this.code === 1; }
}

const directEffect = new Effect(0);
const invocationEffect = new Effect(1);
const scalarEffect = new Effect(2);

function effect(ops: Actions, syntax: Syntax, headers: Headers, action: Action): Effect | null {
    if (action.kind.same(actThrow)) return directEffect;
    if (action.kind.same(actConstruct)) return ops.construction.get(action).initializer === null ? null : invocationEffect;
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) return invocationEffect;
    if (action.kind.same(actResourceCall)) return ops.resourceCall.get(action).target.operation.same(resourceLock) ? directEffect : null;
    if (action.kind.same(actExternalCall)) {
        const external = headers.external.selected(syntax, ops.externalCall.get(action).target.declaration);
        return !syntax.external(external).effects.mayFail ? null : directEffect;
    }
    if (action.kind.same(actAwait)) return directEffect;
    if (action.kind.same(actSourceCall)) {
        return legacyFunctionModifier(syntax, syntax.definition(ops.sourceCall.get(action).target.declaration.position)) === null
            ? invocationEffect : null;
    }
    if (action.kind.same(actMethodCall)) return invocationEffect;
    if (action.kind.same(actIndexRead) || action.kind.same(actIndexCopy) || action.kind.same(actIndexPlace)) {
        return ops.index.get(action).dynamic() ? directEffect : null;
    }
    if (action.kind.same(actValueCall)) return invocationEffect;
    if (action.kind.same(actConvert)) return ops.conversion.get(action).policy.same(modeChecked) || ops.conversion.get(action).target.rule.same(convertTruncateOrFault) ? scalarEffect : null;
    if (action.kind.same(actArithmetic) || action.kind.same(actCompound)) {
        if (ops.arithmetic.get(action).policy.same(modeIEEE)) return null;
        return ops.arithmetic.get(action).policy.same(modeChecked) || shift(ops.arithmetic.get(action).operator)
            || ops.arithmetic.get(action).operator.same(opDivide) || ops.arithmetic.get(action).operator.same(opRemainder) ? scalarEffect : null;
    }
    return null;
}

export class InvocationTarget implements ImplicitlyCopyable {
    readonly definition: NodeId | null;

    constructor(definition: NodeId | null) { this.definition = definition; }
}

export const opaqueTarget = new InvocationTarget(null);

export function invokedDefinition(syntax: Syntax, builder: BodyBuilder, call: NodeId, action: Action,
    reports: mut<Reports>): InvocationTarget | null {
    if (action.kind.same(actConstruct)) {
        const initializer = builder.output.ops.construction.get(action).initializer;
        return initializer === null ? null : new InvocationTarget(syntax.definition(initializer.declaration.position));
    }
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) {
        return new InvocationTarget(syntax.definition(builder.output.ops.slot.get(action).declaration.position));
    }
    if (action.kind.same(actMethodCall)) {
        const target = syntax.definition(builder.output.ops.methodCall.get(action).target.declaration.position);
        return legacyKind(syntax, target).same(formRequirement) ? opaqueTarget : new InvocationTarget(target);
    }
    if (action.kind.same(actExternalCall) || action.kind.same(actSourceCall)) {
        return new InvocationTarget(syntax.definition(builder.output.ops.functionTarget(action).declaration.position));
    }
    if (action.kind.same(actValueCall)) return callableSource(syntax, builder, syntax.child(call, 0), reports);
    return null;
}

export function callableSource(syntax: Syntax, builder: BodyBuilder, expression: NodeId,
    reports: mut<Reports>): InvocationTarget | null {
    let node = legacyUngroup(syntax, expression);
    while (true) {
        if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return null;
        const action = builder.action(node);
        if (action !== null && (action.kind.same(actExternalValue) || action.kind.same(actFunctionValue))) {
            return new InvocationTarget(syntax.definition(builder.output.ops.named.get(action).declaration.position));
        }
        if (action !== null && action.kind.same(actClosure)) return new InvocationTarget(node);
        if (action !== null && (action.kind.same(actExplicitMove) || action.kind.same(actMoveClosure) || action.kind.same(actExplicitCopy))) {
            node = legacyUngroup(syntax, legacyArgument(syntax, node, 0));
            continue;
        }
        if ((action === null || (!action.kind.same(actLocalRead) && !action.kind.same(actLocalCopy)))
            || !legacyKind(syntax, builder.output.ops.local.get(action).local).same(formConst)) return opaqueTarget;
        const source = syntax.child(builder.output.ops.local.get(action).local, syntax.childCount(builder.output.ops.local.get(action).local) - 1);
        if (syntax.subtreeEnd(source) > node.position) throw new Error("Unbound callable initializer");
        node = legacyUngroup(syntax, source);
    }
}

class FailureTarget implements ImplicitlyCopyable {
    readonly position: uint32 | null;

    constructor(position: uint32 | null) { this.position = position; }
}

const directFailure = new FailureTarget(null);

class Summary {
    readonly body: NodeId;
    readonly target: FailureTarget;
    private callers: Uint32Vector | null;
    failing: boolean;

    constructor(body: NodeId, position: uint32) {
        this.body = body;
        this.target = new FailureTarget(position);
        this.callers = null;
        this.failing = false;
    }

    link(this: mut<Summary>, caller: uint32): void {
        if (this.callers === null) this.callers = new Uint32Vector(0xffff_ffff);
        this.callers.append(caller);
    }

    count(): uint32 { return this.callers === null ? 0 : this.callers.count(); }

    caller(index: uint32): uint32 {
        if (this.callers === null) throw new Error("Missing failure dependency");
        return this.callers.at(index);
    }
}

class Risk implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 4) throw new Error("Unknown failure obligation");
        this.code = code;
    }

    wholeBody(): boolean { return this.code === 0; }

    finding(site: Span, origin: Span): Finding {
        if (this.wholeBody()) return Finding.plain(issueDROP03, site, origin);
        if (this.code === 1) return Finding.plain(issueFINISH02, site, origin);
        if (this.code === 2) return Finding.plain(issueMOVE02, site, origin);
        if (this.code === 3) return Finding.plain(issueARROW02, site, origin);
        return Finding.plain(issueLOAN02, site, origin);
    }
}

export const dropRisk = new Risk(0);
export const disposalRisk = new Risk(1);
export const holeRisk = new Risk(2);
export const captureRisk = new Risk(3);
export const loanRisk = new Risk(4);

class Boundary implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly origin: Span;
    readonly reason: Risk;

    constructor(node: NodeId, origin: Span, reason: Risk) {
        this.reason = reason;
        this.node = node;
        this.origin = origin;
    }
}

class Pending implements ImplicitlyCopyable {
    readonly boundary: uint32;
    readonly target: FailureTarget;

    constructor(boundary: uint32, target: FailureTarget) {
        this.boundary = boundary;
        this.target = target;
    }
}

class FailureGraph {
    private positions: PairIndex;
    private reached: List<Summary>;
    private failures: Uint32Vector;
    private pending: List<Pending>;
    private facts: ScalarFacts;

    constructor(nodes: uint32) {
        this.positions = new PairIndex();
        this.reached = createList<Summary>();
        this.failures = new Uint32Vector(nodes);
        this.pending = createList<Pending>();
        this.facts = ScalarFacts.forBody(null);
    }

    private summary(this: mut<FailureGraph>, id: NodeId): FailureTarget {
        const next = rowCount(this.reached);
        const existing = this.positions.insert(id.position, 0, next);
        if (existing === null) appendRow(this.reached, new Summary(id, next));
        return rowAt(this.reached, existing ?? next).target;
    }

    private fail(this: mut<FailureGraph>, position: uint32): void {
        let summary = editRow(this.reached, position);
        if (summary.failing) return;
        summary.failing = true;
        this.failures.append(position);
    }

    private resolve(this: mut<FailureGraph>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
        reports: mut<Reports>): FailureTarget | null {
        const action = builder.action(node);
        if (action === null) throw new Error("Missing selected boundary");
        const target = effect(builder.output.ops, syntax, headers, action);
        if (target === null) return null;
        if (target.direct()) return directFailure;
        if (target.invokes()) {
            const selected = invokedDefinition(syntax, builder, node, action, reports);
            if (selected === null) return null;
            const source = selected.definition;
            if (source === null) return directFailure;
            const kind = legacyKind(syntax, source);
            if (kind.same(formExternalFunction)) {
                const position = headers.external.lookup(source);
                return position !== null && !syntax.external(position).effects.mayFail ? null : directFailure;
            }
            if (kind.same(formArrow)) return this.summary(legacyArrowBody(syntax, source));
            return legacyFunctionModifier(syntax, source) === null ? this.summary(legacyBody(syntax, source)) : null;
        }
        const types = headers.types();
        if (action.kind.same(actConvert) && builder.output.ops.conversion.get(action).policy.same(modeChecked)) {
            const from = numeric(types.kind(types.parameterType(builder.output.ops.conversion.get(action).target.type, 0)));
            if (from === null) throw new Error("Missing integer conversion source");
            const to = builder.output.ops.conversion.get(action).target.domain;
            if (signedInteger(from) === signedInteger(to) ? widthOf(from) <= widthOf(to)
                : signedInteger(to) && widthOf(from) < widthOf(to)) return null;
        }
        if (action.kind.same(actArithmetic) || action.kind.same(actCompound)) {
            const operator = builder.output.ops.arithmetic.get(action).operator;
            const domain = builder.output.ops.arithmetic.get(action).domain;
            const policy = builder.output.ops.arithmetic.get(action).policy;
            const compound = action.kind.same(actCompound);
            if (shift(operator) || operator.same(opDivide) || operator.same(opRemainder)) {
                const fact = this.facts.operand(syntax, builder, headers, syntax.child(node, 1), reports);
                if (fact === null) return null;
                const operand = fact.number();
                if (operand === null) return directFailure;
                const zero = operand.bits.low === 0 && operand.bits.high === 0;
                if (shift(operator)) {
                    if (operator.same(opShiftRight) || !policy.same(modeChecked) || zero) return null;
                } else {
                    if (zero) return directFailure;
                    if (operator.same(opRemainder) || !policy.same(modeChecked) || !signedInteger(domain)) return null;
                    const divisor = signedWide(wideInteger(operand.bits), widthOf(domain));
                    if (compareWide(divisor, negateWide(wideWord(1))) !== 0) return null;
                }
            }
            if (compound) return directFailure;
        }
        const result = this.facts.operand(syntax, builder, headers, node, reports);
        return result !== null && result.value === null ? directFailure : null;
    }

    solve(this: mut<FailureGraph>, syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>,
        skipped: PairIndex, reports: mut<Reports>): boolean {
        for (let index: uint32 = 0; index < builder.failures.count(); index += 1) {
            const boundary = builder.failures.at(index);
            if (boundary.reason.wholeBody()) {
                const target = this.summary(boundary.node);
                appendRow(this.pending, new Pending(index, target));
                continue;
            }
            const target = this.resolve(syntax, builder, headers, boundary.node, reports);
            if (reports.stopped()) return false;
            if (target !== null) appendRow(this.pending, new Pending(index, target));
        }
        for (let index: uint32 = 0; index < rowCount(this.reached); index += 1) {
            const block = rowAt(this.reached, index).body;
            const end = syntax.subtreeEnd(block);
            if (!reports.admitWork(chargeFlow, end - block.position, syntax.span(block))) return false;
            for (let position = block.position; position < end; position += 1) {
                const node = new Id<Node>(position);
                const action = builder.action(node);
                if (action !== null && action.kind.same(actTry)) {
                    if (legacyCatchBody(syntax, node) !== null) position = syntax.subtreeEnd(legacyTryBody(syntax, node)) - 1;
                    const finalizer = legacyFinallyBody(syntax, node);
                    if (finalizer !== null && !builder.output.ops.protection.get(action).resumes) position = builder.output.ops.protection.get(action).finalizes
                        ? finalizer.position - 1 : syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action !== null && action.kind.same(actClosure)) {
                    position = syntax.subtreeEnd(node) - 1;
                    continue;
                }
                if (action === null || skipped.lookup(position, 0) !== null) continue;
                const target = this.resolve(syntax, builder, headers, node, reports);
                if (reports.stopped()) return false;
                if (target === null) continue;
                if (target.position === null) {
                    this.fail(index);
                    break;
                }
                editRow(this.reached, target.position).link(index);
            }
        }
        for (let index: uint32 = 0; index < this.failures.count(); index += 1) {
            const failed = this.failures.at(index);
            const summary = rowAt(this.reached, failed);
            const count = summary.count();
            if (!reports.admitWork(chargeFlow, count, syntax.span(summary.body))) return false;
            for (let slot: uint32 = 0; slot < count; slot += 1) {
                const caller = rowAt(this.reached, failed).caller(slot);
                this.fail(caller);
            }
        }
        for (let index: uint32 = 0; index < rowCount(this.pending); index += 1) {
            const item = rowAt(this.pending, index);
            const target = item.target.position;
            if (target !== null && !rowAt(this.reached, target).failing) continue;
            const boundary = builder.failures.at(item.boundary);
            const site = syntax.span(boundary.node);
            if (!reports.report(boundary.reason.finding(site, boundary.origin))) return false;
        }
        return true;
    }
}

export function failureEdge(ops: Actions, syntax: Syntax, headers: Headers, action: Action): boolean { return effect(ops, syntax, headers, action) !== null; }

export class FailureChecks {
    private excluded: NodeList;
    private obligations: List<Boundary>;

    constructor() {
        this.obligations = createList<Boundary>();
        this.excluded = new IdList<Node>();
    }

    first(): NodeId | null { return this.count() === 0 ? null : rowAt(this.obligations, 0).node; }

    inactive(site: Span, reports: mut<Reports>): PairIndex | null {
        if (!reports.admitWork(chargeFlow, this.excluded.count(), site)) return null;
        let result = new PairIndex();
        for (let index: uint32 = 0; index < this.excluded.count(); index += 1) {
            result.insert(this.excluded.at(index).position, 0, 0);
        }
        return move(result);
    }

    skips(): uint32 { return this.excluded.count(); }
    count(): uint32 { return rowCount(this.obligations); }

    rewind(this: mut<FailureChecks>, skipped: uint32, count: uint32): void {
        this.excluded.truncate(skipped);
        while (rowCount(this.obligations) > count) popRow(this.obligations);
    }

    protect(this: mut<FailureChecks>, syntax: Syntax, node: NodeId, origin: Span, reason: Risk,
        reports: mut<Reports>): boolean {
        if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return false;
        appendRow(this.obligations, new Boundary(node, origin, reason));
        return true;
    }

    exclude(this: mut<FailureChecks>, ops: Actions, syntax: Syntax, headers: Headers, node: NodeId, action: Action): void {
        if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall) || effect(ops, syntax, headers, action) !== null) this.excluded.append(node);
    }

    at(index: uint32): Boundary { return rowAt(this.obligations, index); }
}

export function closeFailures(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, skipped: PairIndex,
    reports: mut<Reports>): boolean {
    let graph = new FailureGraph(syntax.count());
    return graph.solve(syntax, builder, headers, skipped, reports);
}
