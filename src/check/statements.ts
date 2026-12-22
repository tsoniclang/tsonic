import { chargeCandidate, chargeFlow, chargeLiteral } from "../model/charges.js";
import { issueFINISH02, issueLOCK01, issueUNSAFE02 } from "../model/codes.js";
import { kindNever } from "../model/type-kinds.js";
import { actArithmetic, actAwait, actBindLocal, actClosure, actCompound, actComptime, actConvert, actDiscard,
    actExternalCall, actFieldPlace, actFixedArrayElements, actIndexPlace, actLocalPlace, actOperatorUpdate,
    actParameterPlace, actResourceCall, actThrow, actYield } from "./action-kinds.js";
import { formAssign, formAwait, formCall, formCoalesce, formConditional, formConst, formConstruct, formConstructor,
    formFloatLiteral, formFor, formGroupedExpression, formIf, formIntegerLiteral, formLet, formLogicalAnd,
    formLogicalNot, formLogicalOr, formMember, formReturn, formThrow, formUnaryMinus, formUnaryPlus,
    formUninitializedLet, formUsing, formWhile, formYield } from "../syntax/forms.js";
import { type ExitReason, exitThrow, exitClose, exitNormal, exitReturn, exitNoReturn } from "./control.js";
import { calleePosition, receiverPosition, updatePosition, valuePosition, writePosition } from "./position.js";
import { recordWrite } from "./retention.js";
import { PreparedInputs, producesObligation, releaseFailure } from "./release.js";
import { continuation, suspendFinalizers } from "./transport.js";
import { acquireGuard } from "./guards.js";
import { checkConditions, inlineOperand } from "./external.js";
import { bindLoan, resultNeedsCopy } from "./loans.js";
import type { ResultBindingId } from "../types/origins.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { shift, modeChecked } from "../model/operators.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { OperandExits } from "./operand-exits.js";
import { editLast } from "../platform/stack.js";
import { PairIndex } from "../platform/pair-index.js";
import type { Headers } from "../signatures/headers.js";
import type { Syntax } from "../syntax/tree.js";
import { checkAccess, needsAccessCheck } from "./access.js";
import { checkCount } from "./arithmetic.js";
import { contextualArrow } from "./closures.js";
import type { BodyBuilder } from "./contexts.js";
import { applyAlternatives, forgetReplacements, knownEffects } from "./effects.js";
import { assignedCase } from "./refinement.js";
import { checkResult, decide, Visit } from "./expressions.js";
import { PendingLiteral, resolveOperands } from "./literals.js";
import { Initialization } from "./initialization.js";
import type { Invocation } from "./invocation.js";
import { LocalFlow } from "./locals.js";
import { Completion } from "./contexts.js";
import { disposalRisk, failureEdge } from "./failures.js";
import { type Action, type Branch, resourceLock, selectedSignature } from "./operations.js";
import { Alternatives, argumentsReady, rankCandidates } from "./selection.js";
import { prepareInputs } from "./static-inputs.js";

export class Statement {
    readonly initializer: boolean;
    pending: List<Visit>;
    checkPlaces: boolean;
    prepared: PreparedInputs | null;
    returned: NodeId | null;
    contract: ResultBindingId | null;
    inactive: PairIndex | null;
    suspended: NodeId | null;
    failed: boolean;
    inspect: boolean;
    preview: Alternatives | null;

    constructor(initializer: boolean) {
        this.initializer = initializer;
        this.pending = createList<Visit>();
        this.checkPlaces = false;
        this.prepared = null;
        this.returned = null;
        this.contract = null;
        this.inactive = null;
        this.suspended = null;
        this.failed = false;
        this.inspect = false;
        this.preview = null;
    }

    abandon(this: mut<Statement>, locals: mut<LocalFlow>, reports: mut<Reports>): void {
        while (rowCount(this.pending) !== 0 && !reports.stopped()) {
            const visit = popRow(this.pending);
            visit.abandonArms(locals, reports);
        }
    }

    paused(): boolean { return this.suspended !== null || this.inspect; }

    returnsValue(headers: Headers): boolean {
        return this.contract !== null && headers.types().binding(this.contract).access.value();
    }
}

export function inspectArguments(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
    builder: mut<BodyBuilder>, frame: owned<Invocation>, reports: mut<Reports>): Invocation {
    frame.cursor.failed = true;
    const call = popRow(frame.cursor.pending);
    const root = call.node;
    const site = syntax.span(root);
    // A deferred range can span gaps in the saved operand prefix.
    if (!reports.admitWork(chargeCandidate, call.next, site)) return move(frame);
    const next = call.next;
    const blocked = call.blocked;
    const protectedOperation = call.protectedOperation;
    const prefix = call.literals === null ? null : call.literals.mark();
    const established = frame.locals.writes.hasPlaces();
    let trial = new LocalFlow(syntax, null, frame.locals.arrow);
    frame = Initialization.preview(move(frame), trial.writes, site, reports);
    if (reports.stopped()) return move(frame);
    const mark = builder.mark();
    const obligations = headers.mark();
    const findings = reports.beginFlow();
    let inquiry = new Statement(false);
    inquiry.preview = new Alternatives();
    appendRow(inquiry.pending, move(call));
    builder.preparation.beginArguments();
    const result = walk(syntax, bindings, headers, owner, builder, root, trial, inquiry, reports);
    if (established) frame.locals.writes.restorePlaces(move(trial));
    builder.preparation.endArguments();
    if (reports.stopped() || builder.preparation.pending()) return move(frame);
    if (!reports.admitWork(chargeCandidate, builder.since(mark), site)) return move(frame);
    builder.rewind(mark);
    headers.rewind(obligations);
    if (!reports.settleFlow(findings, result === null) || result === null) return move(frame);
    if (inquiry.preview === null || inquiry.preview.selected === null) throw new Error("Missing contextual signature");
    if (!frame.locals.writes.live() || !frame.locals.writes.openChoice(root)) inquiry.preview.viable = null;
    let completed = popRow(inquiry.pending);
    if (completed.node.index() !== root.index() || rowCount(inquiry.pending) !== 0) throw new Error("Wrong preview root");
    completed.next = next;
    completed.blocked = blocked;
    completed.protectedOperation = protectedOperation;
    if (prefix === null) completed.literals = null;
    else {
        if (completed.literals === null) throw new Error("Missing operand prefix");
        completed.literals.rewind(prefix);
    }
    completed.alternatives = move(inquiry.preview);
    inquiry.preview = null;
    appendRow(frame.cursor.pending, move(completed));
    frame.cursor.failed = false;
    return move(frame);
}

export function checkStatement(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId,
    builder: mut<BodyBuilder>, root: NodeId, locals: mut<LocalFlow>, cursor: mut<Statement>,
    reports: mut<Reports>): ExitReason | null {
    if (cursor.failed) {
        cursor.failed = false;
        cursor.inspect = false;
        cursor.suspended = null;
        cursor.abandon(locals, reports);
        return null;
    }
    if (!cursor.paused()) {
        cursor.checkPlaces = false;
        cursor.prepared = null;
        locals.exits = null;
        cursor.returned = null;
        cursor.inactive = null;
        if (builder.preparation.trial()) locals.beginTest();
        if (!prepareInputs(syntax, bindings, headers, builder, locals, root, reports)) return null;
        const form = syntax.kind(root);
        const annotation = cursor.initializer ? syntax.localType(bindings.definition(owner))
            : form.same(formLet) || form.same(formConst) ? syntax.localType(root) : null;
        const expressionBody = locals.arrow !== null && syntax.arrowBody(locals.arrow.site).index() === root.index();
        const callable = locals.arrow === null ? null : builder.action(locals.arrow.site);
        cursor.contract = !form.same(formReturn) && !expressionBody ? null : headers.types().resultBindingId(
            callable !== null && callable.kind.same(actClosure) ? callable.type : headers.callableType(syntax, owner));
        const destination = form.same(formThrow) ? headers.editTypes().errorType()
            : form.same(formReturn) || expressionBody ? locals.arrow === null ? headers.declaredBodyResult(syntax, owner) : locals.arrow.result
            : form.same(formYield) && locals.arrow === null && syntax.isGenerator(bindings.definition(owner))
                ? headers.types().argument(headers.resultType(syntax, owner), 0)
            : annotation === null ? null : headers.typeAt(annotation);
        const value = cursor.initializer || (expressionBody && cursor.returnsValue(headers));
        let statement = new Visit(syntax, bindings, owner, root, value,
            destination, false, valuePosition, headers, builder, reports);
        if (!locals.writes.live()) statement.inactiveRoot = root;
        appendRow(cursor.pending, move(statement));
    }
    cursor.inspect = false;
    const result = walk(syntax, bindings, headers, owner, builder, root, locals, cursor, reports);
    if (result === null && !cursor.paused()) cursor.abandon(locals, reports);
    return result;
}

function deliver(syntax: Syntax, headers: Headers, cursor: mut<Statement>, source: NodeId, reports: mut<Reports>): boolean {
    const returnsValue = cursor.returnsValue(headers);
    if (rowCount(cursor.pending) === 0) {
        if (returnsValue) return true;
        reports.report(Finding.release(issueFINISH02, syntax.span(source), syntax.span(source)));
        return false;
    }
    let parent = editLast(cursor.pending);
    const kind = syntax.kind(parent.node);
    if (kind.same(formGroupedExpression) || kind.same(formConditional) || kind.same(formCoalesce) || kind.same(formMember)
        || parent.intrinsic !== null && parent.intrinsic.isUnsafeOperation()) {
        parent.obligation = source;
        return true;
    }
    if (kind.same(formReturn) && returnsValue) {
        cursor.returned = source;
        return true;
    }
    if (kind.same(formCall) || kind.same(formConstruct)) {
        if (!reports.admitWork(chargeFlow, 1, syntax.span(source))) return false;
        if (cursor.prepared === null) cursor.prepared = new PreparedInputs();
        cursor.prepared.acquire(source, parent.node, parent.slot(parent.next - 1));
        return true;
    }
    if ((kind.same(formLet) || kind.same(formConst) || kind.same(formAssign)) && parent.next === syntax.childCount(parent.node)) return true;
    reports.report(Finding.release(issueFINISH02, syntax.span(parent.node), syntax.span(source)));
    return false;
}

function walk(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId, builder: mut<BodyBuilder>,
    root: NodeId, locals: mut<LocalFlow>, cursor: mut<Statement>, reports: mut<Reports>): ExitReason | null {
    const definition = bindings.definition(owner);
    const initializer = cursor.initializer;
    const suspending = !builder.preparation.trial() && locals.arrow === null && syntax.functionModifier(definition) !== null;
    const trial = builder.preparation.trial();
    const inspecting = cursor.preview !== null;
    const form = syntax.kind(root);
    const annotation = form.same(formLet) || form.same(formConst) ? syntax.localType(root) : null;
    const destination = rowAt(cursor.pending, 0).expected;
    const returnsValue = form.same(formReturn) && cursor.returnsValue(headers);
    let composed: Branch | null = null;
    while (rowCount(cursor.pending) !== 0) {
        const depth = rowCount(cursor.pending);
        let current = editLast(cursor.pending);
        const node = current.node;
        if (inspecting && !reports.admitWork(chargeCandidate, 1, syntax.span(node))) return null;
        const kind = syntax.kind(node);
        if (kind.same(formCall) && current.next === 1) {
            if (current.intrinsic !== null && current.intrinsic.isUnsafeOperation() && inlineOperand(syntax, node) === null) {
                reports.report(Finding.external(issueUNSAFE02, syntax.span(node), null));
                return null;
            }
            current.next = syntax.firstArgument(node);
            const list = locals.writes.hasTransfers() ? syntax.typeArguments(node) : null;
            if (list !== null) {
                const count = syntax.childCount(list);
                if (!reports.admitWork(chargeFlow, count, syntax.span(list))) return null;
                for (let slot: uint32 = 0; slot < count; slot += 1) {
                    const term = syntax.child(list, slot);
                    const source = builder.inputSource(term);
                    if (source !== null && source.local !== null && syntax.kind(source.local).same(formConst)) {
                        locals.writes.observeInput(term, source.local);
                    }
                }
            }
        }
        let end: uint32;
        if (kind.same(formFor)) {
            const first: uint32 = syntax.loopInitializer(node) === null ? 0 : 1;
            end = syntax.loopTest(node) === null ? first : first + 1;
        } else end = kind.same(formMember) || kind.same(formIf) || kind.same(formWhile) ? 1 : syntax.childCount(node);
        if (current.next < end) {
            if (current.next === 1 || current.next === 2) {
                current.beforeArm(syntax, builder, definition, headers, locals, move(composed), reports);
                if (reports.stopped() || builder.preparation.pending()) return null;
            }
            composed = null;
            const child = current.intrinsic !== null && current.intrinsic.isUnsafeOperation()
                ? syntax.arrowBody(syntax.ungroup(syntax.argument(node, 0))) : syntax.child(node, current.slot(current.next));
            const position = kind.same(formMember) ? receiverPosition
                : kind.same(formAssign) && current.next === 0 ? writePosition
                : current.update && current.next === 0 ? updatePosition
                : kind.same(formGroupedExpression) ? current.position
                : kind.same(formCall) && current.next === 0 ? calleePosition : valuePosition;
            const left = kind.same(formAssign) && current.next === 1 && locals.writes.owner !== null
                ? builder.action(syntax.ungroup(syntax.child(node, 0))) : null;
            const loanField = left !== null && left.kind.same(actFieldPlace) && !builder.output.ops.field.get(left).installation.value();
            const result = current.construction !== null && current.construction.kind.same(actFixedArrayElements)
                || kind.same(formAwait) || kind.same(formYield)
                || kind.same(formThrow) || (kind.same(formReturn) && returnsValue)
                || ((kind.same(formLet) || kind.same(formConst)) && (annotation === null || headers.loanAccess(bindings, annotation).value()))
                || (kind.same(formAssign) && current.next === 1 && !loanField) || (current.resultPosition
                && (current.intrinsic !== null && current.intrinsic.isUnsafeOperation() || kind.same(formCoalesce)
                    || kind.same(formGroupedExpression) || (kind.same(formConditional) && current.next !== 0)));
            let expected = current.childType(syntax, bindings, headers, builder, reports);
            if (reports.stopped() || builder.preparation.pending()) return null;
            current.next += 1;
            let deferJoin = current.deferJoin && (kind.same(formGroupedExpression)
                || ((kind.same(formConditional) || kind.same(formCoalesce)) && current.next > 1));
            if (expected === null && kind.same(formCall) && current.candidates !== null) {
                const arrow = contextualArrow(syntax, bindings, owner, child);
                const expression = syntax.kind(syntax.ungroup(child));
                const choice = expression.same(formConditional) || expression.same(formCoalesce);
                if (arrow !== null || choice) {
                    if (current.alternatives !== null && current.alternatives.selected !== null) {
                        expected = headers.types().parameterType(current.alternatives.selected.signature,
                            current.next - 1 - syntax.firstArgument(node));
                    } else if (!inspecting) {
                        current.next -= 1;
                        cursor.inspect = true;
                        return null;
                    } else if (arrow !== null) {
                        if (!prepareInputs(syntax, bindings, headers, builder, locals, arrow.site, reports)) return null;
                        current.deferArrow(arrow);
                        continue;
                    } else if (depth === 1) deferJoin = true;
                }
            }
            if (current.blocked) locals.writes.enter(false);
            if (!prepareInputs(syntax, bindings, headers, builder, locals, child, reports)) return null;
            let operand = new Visit(syntax, bindings, owner, child, result, expected,
                current.checked || current.intrinsic !== null && current.intrinsic.isOverflowScope(), position, headers, builder, reports);
            operand.deferJoin = deferJoin;
            operand.moving = current.intrinsic !== null && current.intrinsic.isMoveOperation()
                || (kind.same(formGroupedExpression) && current.moving);
            if (current.intrinsic !== null && current.intrinsic.isUnsafeOperation()) operand.acknowledgement = node;
            else if (kind.same(formGroupedExpression)) operand.acknowledgement = current.acknowledgement;
            operand.inactiveRoot = current.operandRegion(child);
            operand.runtime = current.runtime && !current.blocked && (current.intrinsic === null || !current.intrinsic.isComptimeOperation());
            appendRow(cursor.pending, move(operand));
            if (reports.stopped()) return null;
            continue;
        }
        let branch: Branch | null = null;
        if (kind.same(formLogicalAnd) || kind.same(formLogicalOr)) {
            composed = current.compose(syntax, builder, definition, headers, locals, move(composed), reports);
            if (composed === null) return null;
        } else if (!kind.same(formGroupedExpression) && !kind.same(formLogicalNot)) {
            if (kind.same(formIf) || kind.same(formFor) || kind.same(formWhile)) branch = move(composed);
            composed = null;
        }
        if (!current.finishArms(headers, locals, reports)) return null;
        let visit = popRow(cursor.pending);
        if (builder.preparation.pending()) return null;
        if (kind.same(formIntegerLiteral) || kind.same(formFloatLiteral)) {
            const span = syntax.span(node);
            if (!reports.admitWork(chargeLiteral, span.end() - span.start(), span)) return null;
            let literal = new PendingLiteral(kind.same(formFloatLiteral));
            if (!literal.read(syntax, node, reports)) {
                if (reports.stopped() || rowCount(cursor.pending) === 0) return null;
                continue;
            }
            let outer = node;
            let signed = false;
            while (rowCount(cursor.pending) !== 0) {
                const wrapper = rowAt(cursor.pending, rowCount(cursor.pending) - 1).node;
                const operation = syntax.kind(wrapper);
                if (!operation.same(formGroupedExpression)) {
                    if (signed || (!operation.same(formUnaryMinus) && !operation.same(formUnaryPlus))) break;
                    signed = true;
                    literal.negative = operation.same(formUnaryMinus);
                }
                if (inspecting && !reports.admitWork(chargeCandidate, 1, syntax.span(wrapper))) return null;
                outer = wrapper;
                popRow(cursor.pending);
            }
            if (rowCount(cursor.pending) === 0) return literal.commit(syntax, builder, headers.editTypes(), outer, destination, reports) ? exitNormal : null;
            editLast(cursor.pending).deferLiteral(move(literal));
            continue;
        }
        if (visit.literals !== null && !kind.same(formCall) && !kind.same(formConstruct)) {
            if (visit.operator === null) {
                const expected = kind.same(formAssign) ? builder.actionType(syntax.child(node, 0)) : visit.expected ?? visit.present;
                resolveOperands(syntax, builder, headers.editTypes(), node, visit.literals, expected, visit.operator, reports);
                if (reports.stopped()) return null;
            }
        }
        if (trial && kind.same(formAssign)) {
            const target = builder.action(syntax.ungroup(syntax.child(node, 0)));
            if (target !== null && !target.kind.same(actLocalPlace) && !target.kind.same(actParameterPlace)
                && !target.kind.same(actFieldPlace) && !target.kind.same(actIndexPlace)) {
                const right = syntax.child(node, 1);
                const expected = target.type;
                const value = builder.actionType(right);
                if (value === null || !builder.fit(syntax, headers, right, expected, value, null, reports)) return null;
                return visit.blocked ? exitNoReturn : exitNormal;
            }
        }
        if (cursor.preview !== null && rowCount(cursor.pending) === 0) {
            if (!kind.same(formCall) || visit.candidates === null) {
                throw new Error("Missing previewed call");
            }
            if (!argumentsReady(syntax, node, builder, visit.literals)) return null;
            const selected = rankCandidates(syntax, node, builder, headers, visit.candidates, visit.literals, cursor.preview, locals, reports);
            if (selected === null) return null;
            if (cursor.preview === null) throw new Error("Missing preview result");
            cursor.preview.selected = move(selected);
            appendRow(cursor.pending, move(visit));
            return exitNormal;
        }
        const resumed = cursor.suspended !== null;
        let fresh: Action | null = null;
        if (cursor.suspended !== null) {
            if (cursor.suspended.index() !== node.index()) throw new Error("Wrong suspended closure");
            cursor.suspended = null;
        } else {
            fresh = decide(syntax, bindings, headers, owner, builder, visit, locals, move(branch), reports);
            if (visit.deferred !== null) {
                if (fresh !== null || !inspecting || rowCount(cursor.pending) === 0) throw new Error("Invalid deferred choice");
                let parent = editLast(cursor.pending);
                parent.deferChoice(visit.deferred);
                parent.completeChild(visit.blocked);
                continue;
            }
        }
        if (!trial && fresh !== null && fresh.kind.same(actResourceCall) && builder.output.ops.resourceCall.get(fresh).target.operation.same(resourceLock)
            && (!form.same(formUsing) || syntax.ungroup(syntax.child(root, 1)).index() !== node.index())) {
            reports.report(Finding.resource(issueLOCK01, syntax.span(node), null));
            return null;
        }
        if (fresh !== null && fresh.kind.same(actComptime) && cursor.checkPlaces) {
            let exits: OperandExits | null = null;
            if (!checkAccess(syntax, bindings, headers, owner, builder, locals.writes, locals.handlers,
                syntax.argument(node, 0), cursor.inactive, reports, exits)) fresh = null;
        }
        if (!trial && !initializer && fresh !== null && fresh.kind.same(actExternalCall)) {
            const target = builder.output.ops.externalCall.get(fresh).target;
            if (!checkConditions(syntax, builder, headers, locals.constants(), node, target, reports)) fresh = null;
        }
        if (!initializer && fresh !== null && (fresh.kind.same(actArithmetic) || fresh.kind.same(actCompound))) {
            const operation = builder.output.ops.arithmetic.get(fresh);
            if (shift(operation.operator)) {
                const domain = operation.domain;
                if (!checkCount(syntax, builder, headers, locals.constants(), node, domain, reports)) fresh = null;
            }
        }
        if (reports.stopped() || builder.preparation.pending()) return null;
        const installed = resumed || fresh !== null;
        if (fresh !== null) {
            let copy = false;
            if (!trial && (visit.resultPosition || fresh.kind.same(actOperatorUpdate))) {
                const inferred = !fresh.kind.same(actOperatorUpdate) && annotation === null && (form.same(formLet) || form.same(formConst))
                    && syntax.ungroup(syntax.child(root, syntax.childCount(root) - 1)).index() === (visit.acknowledgement ?? node).index();
                if (!inferred) {
                    const needed = resultNeedsCopy(builder.output.ops, syntax, headers, node, fresh, reports);
                    if (needed === null) return null;
                    copy = needed;
                }
            }
            builder.decide(node, fresh);
            if (copy) builder.copyResult(node);
        }
        let producedType: TypeId | null = null;
        let discarded = false;
        let checked = false;
        if (installed) {
            const entry = builder.decision(node);
            const role = entry.kind;
            if (resumed && !role.same(actClosure)) throw new Error("Expected installed closure");
            if (!inspecting && !resumed && role.same(actClosure)) {
                cursor.suspended = node;
                appendRow(cursor.pending, move(visit));
                return null;
            }
            if (cursor.prepared !== null && !visit.blocked
                && !cursor.prepared.handoff(builder.output.ops, syntax, headers, node, entry, reports)) return null;
            if (suspending && visit.runtime && visit.inactiveRoot === null && !visit.blocked && locals.writes.live()
                && !continuation(syntax, bindings, headers, builder, owner, locals.writes, node, reports)) return null;
            if (suspending && visit.runtime && visit.inactiveRoot === null && !visit.blocked && locals.writes.live()
                && (role.same(actYield) || role.same(actAwait)) && locals.resources !== null) {
                const held = cursor.prepared === null ? null : cursor.prepared.first();
                if (held !== null) {
                    reports.report(Finding.release(issueFINISH02, syntax.span(node), syntax.span(held)));
                    return null;
                }
                if (!suspendFinalizers(syntax, bindings, headers, builder, owner, locals.writes, node, locals.handlers, reports)) return null;
                if (!locals.resources.suspend(syntax, bindings, headers, builder, owner, locals.writes, node, reports)) return null;
                const target = locals.handlers.intercept(null);
                const boundary = target === null ? definition : locals.handlers.at(target).site;
                if (!reports.admitWork(chargeFlow, 1, syntax.span(node))) return null;
                builder.reachSuspension(node);
                const close = locals.recordExit(node, boundary, true);
                if (locals.resources === null) throw new Error("Missing suspended resources");
                if (!locals.writes.holes().complete(boundary, syntax.span(node), reports)
                    || !locals.resources.check(syntax, headers.types(), locals.writes, boundary, node, reports,
                        builder.failures, false, locals.exits, close)) return null;
                if (target !== null && !locals.handlers.edit(target).route(syntax, headers, locals.writes, new Completion(exitClose, node, null),
                    reports, locals.exits, close)) return null;
            }
            if (!trial && visit.inactiveRoot !== null) {
                const inactive = builder.decision(node);
                if (role.same(actClosure) || role.same(actAwait) || role.same(actYield) || selectedSignature(builder.output.ops, inactive) !== null
                    || locals.writes.locate(builder.output.ops, syntax, definition, inactive) !== null) {
                    if (cursor.inactive === null) cursor.inactive = new PairIndex();
                    cursor.inactive.insert(node.index(), 0, visit.inactiveRoot.index());
                }
            }
            const active = visit.runtime && !visit.blocked && visit.inactiveRoot === null && locals.writes.live();
            const failing = !trial && active && !role.same(actThrow) && failureEdge(builder.output.ops, syntax, headers, builder.decision(node));
            const handler = failing ? locals.handlers.intercept(null) : null;
            let failure: uint32 | null = null;
            if (failing) {
                const pendingOwner = (cursor.prepared === null ? null : cursor.prepared.first()) ?? locals.handlers.abandoned(null);
                if (pendingOwner !== null && !builder.failures.protect(syntax, node, syntax.span(pendingOwner), disposalRisk, reports)) return null;
                const boundary = (handler === null ? null : locals.handlers.at(handler).site) ?? (locals.arrow === null ? null : locals.arrow.site) ?? definition;
                if (locals.writes.loans !== null && (handler !== null || locals.resources !== null && locals.resources.hasBindings())) {
                    failure = locals.recordExit(node, boundary, false);
                }
                if (!releaseFailure(syntax, headers.types(), builder, locals, node, boundary, reports, failure)) return null;
            }
            if (!trial && !builder.recordExecution(syntax, headers, owner, locals.writes, node, active, reports)) return null;
            if (!trial && role.same(actComptime)) {
                if (initializer) builder.moduleRequests.append(node);
                else if (!syntax.isTemplate(owner.index()) && !locals.constants().request(syntax, builder, headers, node, reports)) return null;
            }
            const action = builder.decision(node);
            locals.writes.observe(builder.output.ops, syntax, definition, node, action, reports);
            if (reports.stopped()) return null;
            if (handler !== null && action.kind.same(actExternalCall)) {
                const mark = locals.writes.mark();
                if (!forgetReplacements(syntax, headers, builder, definition, locals.writes, node, action, reports, true)
                    || !locals.handlers.edit(handler).route(syntax, headers, locals.writes, new Completion(exitThrow, node, null),
                        reports, locals.exits, failure)
                    || !locals.writes.rewind(mark, syntax.span(node), reports)) return null;
            }
            let effect = knownEffects;
            if (visit.alternatives !== null && visit.alternatives.viable !== null) {
                if (!kind.same(formCall) || visit.candidates === null) {
                    throw new Error("Missing overload family");
                }
                const selected = applyAlternatives(syntax, builder, definition, locals.writes, node, action, visit.candidates,
                    visit.alternatives.viable, headers, reports);
                if (selected === null) return null;
                effect = selected;
            }
            if (effect.conditionalExit()) visit.conditionalExit = true;
            if (needsAccessCheck(builder.output.ops, headers, action)) {
                cursor.checkPlaces = !trial;
                if (!effect.deferred() && !forgetReplacements(syntax, headers, builder, definition, locals.writes, node, action, reports,
                    false)) return null;
            }
            producedType = action.kind.same(actOperatorUpdate) ? headers.types().resultType(builder.output.ops.slot.get(action).signature) : action.type;
            discarded = role.same(actDiscard);
            checked = (action.kind.same(actArithmetic) || action.kind.same(actConvert)) && builder.output.ops.policyOf(action).same(modeChecked);
            if (!trial && !visit.blocked && visit.inactiveRoot === null && locals.writes.live()
                && locals.resources !== null && !locals.resources.operation(syntax, bindings, headers, builder, locals.writes,
                    definition, node, root, reports)) return null;
            if (handler !== null && !role.same(actExternalCall)
                && !locals.handlers.edit(handler).route(syntax, headers, locals.writes, new Completion(exitThrow, node, null),
                    reports, locals.exits, failure)) return null;
            if (kind.same(formAssign) && !visit.blocked && visit.inactiveRoot === null && locals.writes.live()
                && !assignedCase(syntax, builder, definition, headers.types(), node, locals.writes, reports)) return null;
        }
        const produces = !visit.position.write() && !kind.same(formUninitializedLet);
        const blocked = visit.blocked || (!visit.conditionalExit && produces && producedType !== null && headers.types().kind(producedType).same(kindNever));
        if (!trial && !blocked && visit.inactiveRoot === null && locals.writes.live() && locals.resources !== null) {
            const obligation = producesObligation(builder.activeScopes(), node) ? node : visit.obligation;
            if (obligation !== null && kind.same(formMember) && visit.candidates === null) {
                reports.report(Finding.release(issueFINISH02, syntax.span(node), syntax.span(obligation)));
                return null;
            }
            if (obligation !== null && !deliver(syntax, headers, cursor, obligation, reports)) return null;
        }
        if (rowCount(cursor.pending) === 0) {
            if (!installed) return null;
            if (cursor.contract !== null) {
                if (destination === null) throw new Error("Missing result destination");
                const arrow = locals.arrow;
                const result = arrow !== null ? syntax.arrowResult(arrow.site) ?? arrow.site
                    : syntax.kind(definition).same(formConstructor) ? bindings.nameNode(owner) : headers.annotation(syntax, owner);
                const access = headers.types().binding(cursor.contract).access;
                if (!checkResult(syntax, builder, headers, result, root, destination, reports, access)) return null;
            }
            if (!trial && (cursor.checkPlaces || locals.writes.loans !== null)) {
                // A never-returning operand may have disabled subsequent
                // visits. Start ordered access at the statement's entry.
                const continues = locals.writes.live();
                locals.writes.enter(visit.inactiveRoot === null);
                const valid = checkAccess(syntax, bindings, headers, owner, builder, locals.writes, locals.handlers, root, cursor.inactive,
                    reports, locals.exits);
                locals.exits = null;
                locals.writes.enter(continues);
                if (!valid) return null;
            }
            if (!trial) {
                // Expression statements and loop updates discard a value, not
                // the assignment's installation or constructor loan obligations.
                const effect = discarded ? syntax.child(root, 0) : root;
                const operation = builder.action(effect);
                if (operation === null) return null;
                const effectKind = operation.kind;
                if (!blocked && locals.writes.live()
                    && !recordWrite(syntax, bindings, headers, builder, owner, locals.writes, effect, effectKind, reports)) return null;
                if ((effectKind.same(actBindLocal) || cursor.contract !== null)
                    && !bindLoan(syntax, bindings, owner, headers, builder, locals.writes, effect, cursor.contract, destination,
                        locals.arrow === null ? definition : locals.arrow.site, locals.handlers.count() !== 0, reports)) return null;
            }
            if (!trial && form.same(formUsing) && !blocked
                && !acquireGuard(syntax, bindings, headers, builder, owner, locals.writes, node, reports)) return null;
            if (kind.same(formThrow) && !visit.blocked) return exitThrow;
            if (blocked) return exitNoReturn;
            return kind.same(formReturn) ? exitReturn : exitNormal;
        }
        let parent = editLast(cursor.pending);
        if (kind.same(formMember) || kind.same(formGroupedExpression)) {
            const methods = move(visit.candidates);
            visit.candidates = null;
            if (methods !== null) parent.selectMethods(move(methods));
        }
        if ((visit.intrinsic === null || !visit.intrinsic.isOverflowScope()) && (visit.protectedOperation || checked)) {
            parent.protectedOperation = true;
        }
        if (visit.conditionalExit && syntax.kind(parent.node).same(formGroupedExpression)) parent.conditionalExit = true;
        parent.completeChild(blocked);
    }
    throw new Error("Missing statement");
}
