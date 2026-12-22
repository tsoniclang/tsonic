import { chargeCandidate } from "../model/charges.js";
import { issueACCESS01, issueBODY02, issueBODY03, issueBODY04, issueLOCAL01, issueLOCAL02, issueSUSPEND02,
    issueUNSAFE01 } from "../model/codes.js";
import { kindAbsence, kindBoolean, kindInterface, kindNever, kindNominal, kindString, kindTask, kindUInt32, kindUnion,
    kindVoid } from "../model/type-kinds.js";
import { typeName } from "../model/type-names.js";
import { implicitCopy } from "../model/core.js";
import { actAbsence, actAndThen, actAwait, actConditional, actConditionalParameterWrite, actConstruct, actDiscard,
    actEqual, actExternalValue, actFalse, actFunctionValue, actGroup, actInitializeParameter, actLocalPlace, actNot,
    actNotEqual, actOrElse, actParameterCopy, actParameterPlace, actParameterRead, actReplaceParameter,
    actResourceBuild, actReturn, actString, actThrow, actTrue, actYield } from "./action-kinds.js";
import { type BranchOutcome, thenOnly, eitherArm, neitherArm } from "./control.js";
import { formArrow, formAssign, formAwait, formCall, formCoalesce, formConditional, formConst, formConstruct,
    formExpressionStatement, formExternalFunction, formFalseLiteral, formFor, formForUpdate, formGroupedExpression,
    formIf, formIndex, formLet, formLogicalAnd, formLogicalNot, formLogicalOr, formMember, formNullLiteral,
    formReturn, formStrictEqual, formStrictNotEqual, formStringLiteral, formThis, formThrow, formTrueLiteral,
    formUninitializedLet, formUsing, formValueName, formWhile, formYield } from "../syntax/forms.js";
import type { ExpressionPosition } from "./position.js";
import { selectIndex } from "./indexing.js";
import { formClosure, type PendingArrow } from "./closures.js";
import { partitionAbsence } from "../types/patterns.js";
import type { Bindings } from "../binding/scopes.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { Finding, type Reports } from "../model/issues.js";
import { comparison, type NumericOperator, operatorSlot, shift } from "../model/operators.js";
import { move, Error, type mut, type owned, type uint32 } from "../platform/core.js";
import type { Headers } from "../signatures/headers.js";
import { numericOperator } from "../syntax/events.js";
import type { Syntax } from "../syntax/tree.js";
import { type Types } from "../types/formation.js";
import { accepts, supportsCopy, joinAbsence } from "../types/relations.js";
import { absentEdges, armOrder, ExpressionChoice, testEdges } from "./refinement.js";
import { arithmetic, candidatesFor, updateOperator } from "./arithmetic.js";
import { Alternatives, Candidates } from "./selection.js";
import { valueMode, type ResultMode } from "../types/origins.js";
import { checkCall, checkConstruction, constructionTarget, fixedInput, intrinsicCallee, type Intrinsic } from "./calls.js";
import { declareLocal, type LocalFlow } from "./locals.js";
import { assignProjection, receiver, selectMember } from "./members.js";
import { ChoiceArm, type PendingLiteral, PendingOperands } from "./literals.js";
import type { BodyBuilder } from "./contexts.js";
import { type Action, Branch, evaluation, NamedFunction } from "./operations.js";

export class Visit {
    acknowledgement: NodeId | null;
    inactiveRoot: NodeId | null;
    alternatives: Alternatives | null;
    conditionalExit: boolean;
    runtime: boolean;
    moving: boolean;
    deferJoin: boolean;
    deferred: ChoiceArm | null;
    readonly node: NodeId;
    readonly construction: Action | null;
    readonly position: ExpressionPosition;
    readonly update: boolean;
    readonly resultPosition: boolean;
    readonly operator: NumericOperator | null;
    readonly expected: TypeId | null;
    private readonly dependent: uint32 | null;
    candidates: Candidates | null;
    readonly checked: boolean;
    protectedOperation: boolean;
    obligation: NodeId | null;
    readonly intrinsic: Intrinsic | null;
    next: uint32;
    literals: PendingOperands | null;
    blocked: boolean;
    private choice: ExpressionChoice | null;
    present: TypeId | null;

    constructor(syntax: Syntax, bindings: Bindings, owner: DeclarationId, node: NodeId, resultPosition: boolean,
        expected: TypeId | null, checked: boolean, position: ExpressionPosition,
        headers: mut<Headers>, builder: mut<BodyBuilder>, reports: mut<Reports>) {
        this.acknowledgement = null;
        this.inactiveRoot = null;
        this.alternatives = null;
        this.conditionalExit = false;
        this.runtime = true;
        this.moving = false;
        this.deferJoin = false;
        this.deferred = null;
        this.candidates = null;
        this.protectedOperation = false;
        this.obligation = null;
        this.literals = null;
        this.blocked = false;
        this.choice = null;
        this.present = null;
        this.position = position;
        this.construction = syntax.kind(node).same(formConstruct)
            ? constructionTarget(syntax, bindings, owner, node, headers, builder, reports) : null;
        const update = updateOperator(syntax.kind(node));
        this.update = update !== null;
        this.operator = update ?? numericOperator(syntax.kind(node));
        let dependent: uint32 | null = null;
        const form = syntax.kind(node);
        if (form.same(formStrictEqual) || form.same(formStrictNotEqual)
            || (this.operator !== null && !shift(this.operator) && syntax.childCount(node) === 2)) {
            const left = !this.update && syntax.literalOnly(syntax.child(node, 0));
            const right = syntax.literalOnly(syntax.child(node, 1));
            if (left !== right) dependent = left ? 0 : 1;
        }
        this.dependent = dependent;
        this.expected = expected;
        this.checked = checked;
        this.node = node;
        this.resultPosition = resultPosition;
        const named = form.same(formCall) ? bindings.callTarget(owner, node) : null;
        const family = named === null ? null : named.family;
        if (family !== null && reports.admitWork(chargeCandidate, family.count(), syntax.span(node))) {
            this.candidates = Candidates.declarations(family, null);
        }
        this.intrinsic = !form.same(formCall) ? null : named === null ? bindings.finFactory(owner, node)
            : intrinsicCallee(bindings.coreValue(named));
        this.next = form.same(formFor) ? syntax.loopInitializer(node) === null ? 0 : 1
            : form.same(formUninitializedLet) || form.same(formArrow) ? syntax.childCount(node)
            : form.same(formLet) || form.same(formConst) || form.same(formUsing) ? syntax.childCount(node) - 1
            : form.same(formConstruct) || this.candidates !== null || this.intrinsic !== null ? 1 : 0;
    }

    selectMethods(this: mut<Visit>, methods: owned<Candidates>): void {
        if (this.intrinsic !== null || this.candidates !== null || !methods.hasMethods()) throw new Error("Invalid method group");
        this.candidates = move(methods);
    }

    operandRegion(child: NodeId): NodeId | null {
        return this.blocked || this.choice !== null && !this.choice.enabled() ? child : this.inactiveRoot;
    }

    slot(index: uint32): uint32 { return this.dependent !== null && this.dependent === 0 ? 1 - index : index; }

    childType(this: mut<Visit>, syntax: Syntax, bindings: Bindings, headers: mut<Headers>, builder: mut<BodyBuilder>,
        reports: mut<Reports>): TypeId | null {
        const kind = syntax.kind(this.node);
        if (kind.same(formIndex) && this.next === 1) return headers.editTypes().primitive(kindUInt32);
        if (kind.same(formCoalesce)) return this.expected ?? this.present;
        if (kind.same(formThrow) || kind.same(formReturn) || kind.same(formYield) || kind.same(formLet) || kind.same(formConst)
            || kind.same(formGroupedExpression) || (kind.same(formConditional) && this.next !== 0)
            || (this.intrinsic !== null && (this.intrinsic.isOverflowScope() || this.intrinsic.isComptimeOperation()
                || this.intrinsic.isMoveOperation()))) return this.expected;
        if (this.dependent !== null && this.next === 1) {
            const types = headers.types();
            const slot = operatorSlot(this.operator);
            if (slot !== null) {
                this.candidates = candidatesFor(syntax, bindings, types, builder, this.node, slot, reports);
                if (reports.stopped()) return null;
            }
            if (this.candidates === null) {
                const peer = builder.action(syntax.child(this.node, 1 - this.dependent));
                return peer !== null && types.kind(peer.type).numeric() ? peer.type : null;
            }
            if (this.candidates.count() !== 1) return null;
            const only = this.candidates.at(bindings, 0);
            if (!builder.preparation.requireHeader(syntax, headers.inputs, only, this.node, reports)) return null;
            if (!headers.resolved(syntax, only) || syntax.typeParameterCount(bindings.definition(only)) !== 0) return null;
            return types.parameterType(headers.callableType(syntax, only), this.dependent);
        }
        if (operatorSlot(this.operator) !== null && !syntax.literalOnly(this.node)) return null;
        if ((kind.same(formAssign) || this.update) && this.next === 1) {
            if (this.operator !== null && shift(this.operator)) return headers.editTypes().primitive(kindUInt32);
            return builder.actionType(syntax.child(this.node, 0));
        }
        if (this.construction !== null) {
            if (this.construction.kind.same(actResourceBuild)) return headers.types().parameterType(builder.output.ops.resource.get(this.construction).signature, 0);
            if (!this.construction.kind.same(actConstruct)) return headers.types().argument(this.construction.type, 0);
            const initializer = builder.output.ops.construction.get(this.construction).initializer;
            if (initializer !== null) return headers.types().parameterType(initializer.signature, this.next - 1);
        }
        if (kind.same(formCall)) return fixedInput(syntax, headers, builder, this.node, this.intrinsic, this.candidates, this.next, reports);
        if (this.operator === null || comparison(this.operator)) return null;
        if (shift(this.operator) && this.next === 1) return headers.editTypes().primitive(kindUInt32);
        return this.expected;
    }

    prepareOperator(this: mut<Visit>, syntax: Syntax, bindings: Bindings, types: Types, builder: BodyBuilder, reports: mut<Reports>): void {
        if (this.dependent !== null) return;
        const slot = operatorSlot(this.operator);
        if (slot !== null) this.candidates = candidatesFor(syntax, bindings, types, builder, this.node, slot, reports);
    }

    private pending(this: mut<Visit>): mut<PendingOperands> {
        if (this.literals === null) this.literals = new PendingOperands();
        return this.literals;
    }

    deferLiteral(this: mut<Visit>, literal: owned<PendingLiteral>): void {
        const slot = this.slot(this.next - 1);
        this.pending().addLiteral(slot, move(literal));
    }

    deferArrow(this: mut<Visit>, arrow: PendingArrow): void {
        const slot = this.slot(this.next - 1);
        this.pending().addArrow(slot, arrow);
    }

    deferChoice(this: mut<Visit>, choice: ChoiceArm): void {
        const slot = this.slot(this.next - 1);
        this.pending().addChoice(slot, choice);
    }

    retainJoin(this: mut<Visit>, syntax: Syntax, builder: mut<BodyBuilder>): null {
        this.deferred = ChoiceArm.retain(syntax, builder, this.node, this.present, this.literals);
        return null;
    }

    beforeArm(this: mut<Visit>, syntax: Syntax, builder: mut<BodyBuilder>, owner: NodeId, headers: mut<Headers>,
        locals: mut<LocalFlow>, composed: owned<Branch | null>, reports: mut<Reports>): void {
        if (this.next === 2 && this.choice !== null && this.choice.order.conditional()) {
            this.choice.alternate(locals.writes, headers.types(), reports);
            return;
        }
        if (this.next !== 1) return;
        const order = armOrder(syntax.kind(this.node));
        if (order === null) return;
        const test = syntax.child(this.node, 0);
        const site = syntax.span(this.node);
        let decision: Branch | null;
        if (order.coalescing()) {
            const subject = builder.action(test);
            const cases = subject === null ? null : partitionAbsence(headers.editTypes(), subject.type, reports, site);
            if (reports.stopped()) return;
            this.present = cases === null ? null : cases.remaining;
            decision = absentEdges(syntax, builder, owner, headers.types(), test, cases, locals.writes);
        } else {
            decision = testEdges(syntax, builder, owner, headers, test, move(composed), locals, reports);
            if (reports.stopped()) return;
        }
        if (this.blocked) decision = new Branch(neitherArm, null);
        this.choice = new ExpressionChoice(order, this.node, site, move(decision), locals.writes, headers.types(), reports);
    }

    compose(this: mut<Visit>, syntax: Syntax, builder: mut<BodyBuilder>, owner: NodeId, headers: mut<Headers>,
        locals: mut<LocalFlow>, composed: owned<Branch | null>, reports: mut<Reports>): Branch | null {
        if (this.choice === null) throw new Error("Missing logical choice");
        return this.choice.compose(syntax, builder, owner, locals, headers, this.node, move(composed), reports);
    }

    abandonArms(locals: mut<LocalFlow>, reports: mut<Reports>): void {
        if (this.choice !== null) this.choice.abandon(locals.writes, reports);
    }

    finishArms(this: mut<Visit>, headers: mut<Headers>, locals: mut<LocalFlow>, reports: mut<Reports>): boolean {
        if (this.choice === null) return true;
        if (!this.choice.finish(locals, headers, reports)) return false;
        this.blocked = this.blocked || !this.choice.continues();
        return true;
    }

    delivery(): BranchOutcome {
        if (this.choice === null) throw new Error("Missing delivery choice");
        return this.choice.delivery();
    }

    completeChild(this: mut<Visit>, blocked: boolean): void {
        if (!blocked) return;
        if (this.choice === null) this.blocked = true;
        else this.choice.stop();
    }
}

function name(syntax: Syntax, bindings: Bindings, owner: DeclarationId, headers: mut<Headers>,
    builder: mut<BodyBuilder>, visit: Visit, locals: mut<LocalFlow>, reports: mut<Reports>): Action | null {
    const node = visit.node;
    const target = bindings.expressionValue(owner, node);
    if (target === null) return bindings.missingValue(node, reports);
    if (target.absence()) return evaluation(actAbsence, headers.editTypes().primitive(kindAbsence));
    const local = target.local();
    if (local !== null) {
        return locals.access(syntax, headers.types(), builder, node, local,
            visit.position, visit.resultPosition, reports);
    }
    const binder = target.binder();
    if (binder !== null) {
        const variable = headers.typeAt(binder);
        if (variable === null) return null;
        const domain = headers.types().staticDomain(variable);
        if (domain === null) return null;
        if (!builder.preparation.trial() && visit.position.destination()) {
            reports.report(Finding.local(issueLOCAL02, syntax.span(node), syntax.span(syntax.child(binder, 0))));
            return null;
        }
        return builder.output.ops.addStaticRead(domain, variable);
    }
    const constant = target.constant();
    if (constant !== null) {
        if (!builder.preparation.requireHeader(syntax, headers.inputs, constant, node, reports)) return null;
        if (!headers.resolved(syntax, constant)) {
            if (syntax.localType(bindings.definition(constant)) === null) {
                const active = builder.preparation.current();
                if (active === null || !active.initializing) {
                    builder.preparation.needType(syntax, constant, node, reports, null);
                }
            }
            return null;
        }
        const origin = bindings.nameNode(constant);
        const type = headers.declaredType(syntax, constant);
        if (!builder.preparation.trial() && visit.position.destination()) {
            reports.report(Finding.local(issueLOCAL02, syntax.span(node), syntax.span(origin)));
            return null;
        }
        if (!builder.preparation.trial() && visit.resultPosition && !supportsCopy(headers.types(), type, implicitCopy, reports, syntax.span(node))) {
            if (!reports.stopped()) reports.report(Finding.mismatch(issueBODY04, syntax.span(node),
                syntax.span(origin), "ImplicitlyCopyable", typeName(headers.types().kind(type))));
            return null;
        }
        return builder.output.ops.addConstantRead(type, constant, bindings.definition(constant), visit.resultPosition);
    }
    const family = target.family;
    if (family !== null) {
        const first = family.first;
        if (family.count() !== 1 || syntax.typeParameterCount(bindings.definition(first)) !== 0) {
            reports.report(Finding.unselected(syntax.span(node), syntax.span(bindings.nameNode(first))));
            return null;
        }
        if (!builder.preparation.requireHeader(syntax, headers.inputs, first, node, reports)) return null;
        if (!headers.resolved(syntax, first)) return null;
        if (syntax.kind(bindings.definition(first)).same(formExternalFunction)) {
            const definition = bindings.definition(first);
            const position = headers.external.lookup(definition);
            if (position === null) return null;
            const contract = syntax.external(position);
            if (contract.unsafe() && !builder.preparation.trial()) {
                reports.report(Finding.external(issueUNSAFE01, syntax.span(node), syntax.span(bindings.nameNode(first))));
                return null;
            }
            return builder.output.ops.addNamedFunction(new NamedFunction(actExternalValue, headers.callableType(syntax, first), first, 0, null));
        }
        return builder.output.ops.addNamedFunction(new NamedFunction(actFunctionValue, headers.callableType(syntax, first), first, 0, null));
    }
    const position = target.slot();
    if (position === null) {
        const classOwner = target.classOwner();
        if (classOwner !== null && visit.position.receiver()) {
            return builder.output.ops.addClassQualifier(headers.editTypes().primitive(kindVoid), classOwner);
        }
        reports.report(Finding.unselected(syntax.span(node), classOwner === null ? null : syntax.span(bindings.nameNode(classOwner))));
        return null;
    }
    const signature = headers.callableType(syntax, owner);
    const storage = headers.types().parameterType(signature, position);
    const binding = syntax.parameter(bindings.definition(owner), position);
    const mode = headers.types().parameterAccess(signature, position);
    if (!builder.preparation.trial() && mode.owned() && !visit.position.write()) {
        if (!locals.writes.readableLocal(binding, true)) {
            reports.report(Finding.local(issueLOCAL01, syntax.span(node), syntax.span(binding)));
            return null;
        }
        if (!visit.position.receiver()
            && !locals.writes.availableRoot(binding, storage, syntax.span(node), reports)) return null;
    }
    const type = visit.position.write() ? storage : locals.writes.rootView(binding, storage);
    if (visit.position.destination()) {
        if (!builder.preparation.trial() && mode.read()) {
            reports.report(Finding.access(issueACCESS01, syntax.span(node), syntax.span(binding)));
            return null;
        }
        return builder.output.ops.addParameterAccess(actParameterPlace, type, position, storage);
    }
    if (!visit.resultPosition) return builder.output.ops.addParameterAccess(actParameterRead, type, position, storage);
    if (!builder.preparation.trial() && !supportsCopy(headers.types(), type, implicitCopy, reports, syntax.span(node))) {
        if (!reports.stopped()) {
            const parameter = syntax.parameter(bindings.definition(owner), position);
            reports.report(Finding.mismatch(issueBODY04, syntax.span(node), syntax.span(parameter),
                "ImplicitlyCopyable", typeName(headers.types().kind(type))));
        }
        return null;
    }
    return builder.output.ops.addParameterAccess(actParameterCopy, type, position, storage);
}

function condition(syntax: Syntax, builder: BodyBuilder, types: Types, node: NodeId, reports: mut<Reports>): boolean {
    const operand = builder.action(node);
    if (operand === null) return false;
    const kind = types.kind(operand.type);
    if (kind.same(kindBoolean) || kind.same(kindNever)) return true;
    reports.report(Finding.mismatch(issueBODY03, syntax.span(node), null, "Boolean", typeName(kind)));
    return false;
}

function logical(syntax: Syntax, builder: mut<BodyBuilder>, types: mut<Types>, visit: Visit, reports: mut<Reports>): Action | null {
    const node = visit.node;
    const kind = syntax.kind(node);
    const left = condition(syntax, builder, types, syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    if (kind.same(formLogicalNot)) return left ? evaluation(actNot, types.primitive(kindBoolean)) : null;
    const right = condition(syntax, builder, types, syntax.child(node, 1), reports);
    if (!left || !right) return null;
    return builder.output.ops.addConditional(kind.same(formLogicalAnd) ? actAndThen : actOrElse, types.primitive(kindBoolean), visit.delivery());
}

function equality(syntax: Syntax, bindings: Bindings, builder: BodyBuilder, types: mut<Types>, node: NodeId, reports: mut<Reports>): Action | null {
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.action(first);
    const right = builder.action(second);
    if (left === null || right === null) return null;
    const kind = types.kind(left.type);
    const other = types.kind(right.type);
    if (kind.same(kindVoid) || other.same(kindVoid)) {
        reports.report(Finding.mismatch(issueBODY03, syntax.span(kind.same(kindVoid) ? first : second), null, "Scalar", "Void"));
        return null;
    }
    if (!kind.same(kindAbsence) && !other.same(kindAbsence) && !kind.same(kindNever) && !other.same(kindNever)) {
        const identity = kind.same(kindNominal) && bindings.hasReferenceDecorator(types.nominalOwner(left.type));
        if (!identity && !kind.same(kindString) && !kind.same(kindBoolean) && !kind.numeric()) {
            reports.report(Finding.mismatch(issueBODY03, syntax.span(first), null, "Scalar", typeName(kind)));
            return null;
        }
        if (left.type.index() !== right.type.index()) {
            reports.report(Finding.mismatch(issueBODY03, syntax.span(second), syntax.span(first), typeName(kind), typeName(other)));
            return null;
        }
    }
    const operation = syntax.kind(node).same(formStrictEqual) ? actEqual : actNotEqual;
    return evaluation(operation, types.primitive(kindBoolean));
}

function joinChoice(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, node: NodeId,
    first: NodeId, left: TypeId, second: NodeId, right: TypeId, expected: TypeId | null, reports: mut<Reports>): TypeId | null {
    const site = syntax.span(node);
    if (accepts(headers.types(), left, right, reports, site)) return left;
    if (reports.stopped()) return null;
    if (accepts(headers.types(), right, left, reports, site)) return right;
    if (reports.stopped()) return null;
    if (expected !== null && (headers.types().kind(expected).same(kindInterface) || headers.types().kind(expected).same(kindUnion))
        && builder.fit(syntax, headers, first, expected, left, null, reports)
        && builder.fit(syntax, headers, second, expected, right, null, reports)) return expected;
    if (reports.stopped() || builder.preparation.pending()) return null;
    return joinAbsence(headers.editTypes(), left, right, reports, site);
}

function coalesce(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, visit: mut<Visit>,
    reports: mut<Reports>): Action | null {
    const node = visit.node;
    const first = syntax.child(node, 0);
    const second = syntax.child(node, 1);
    const left = builder.actionType(first);
    const right = builder.actionType(second);
    if (left === null || right === null) return visit.deferJoin ? visit.retainJoin(syntax, builder) : null;
    const kind = headers.types().kind(left);
    const other = headers.types().kind(right);
    if (kind.same(kindVoid) || other.same(kindVoid)) {
        reports.report(Finding.mismatch(issueBODY03, syntax.span(kind.same(kindVoid) ? first : second), null, "Value", "Void"));
        return null;
    }
    const present = visit.present ?? left;
    const result = kind.same(kindNever) ? left : joinChoice(syntax, builder, headers, node, first, present, second, right, visit.expected, reports);
    if (result === null) {
        if (visit.deferJoin && !reports.stopped()) return visit.retainJoin(syntax, builder);
        if (!reports.stopped()) reports.report(Finding.mismatch(issueBODY03, syntax.span(second), syntax.span(first),
            typeName(headers.types().kind(present)), typeName(other)));
        return null;
    }
    return builder.output.ops.addCoalesce(result, present, visit.delivery());
}

function conditional(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, visit: mut<Visit>,
    reports: mut<Reports>): Action | null {
    const node = visit.node;
    const expected = visit.expected;
    const valid = condition(syntax, builder, headers.types(), syntax.child(node, 0), reports);
    if (reports.stopped()) return null;
    const first = syntax.child(node, 1);
    const second = syntax.child(node, 2);
    const left = builder.actionType(first);
    const right = builder.actionType(second);
    if (left === null || right === null) return valid && visit.deferJoin ? visit.retainJoin(syntax, builder) : null;
    const type = joinChoice(syntax, builder, headers, node, first, left, second, right, expected, reports);
    if (type === null) {
        if (valid && visit.deferJoin && !reports.stopped()) return visit.retainJoin(syntax, builder);
        if (!reports.stopped()) {
            reports.report(Finding.mismatch(issueBODY03, syntax.span(second), syntax.span(first),
                typeName(headers.types().kind(left)), typeName(headers.types().kind(right))));
        }
        return null;
    }
    return valid ? builder.output.ops.addConditional(actConditional, type, visit.delivery()) : null;
}

export function checkResult(syntax: Syntax, builder: mut<BodyBuilder>, headers: mut<Headers>, annotation: NodeId, node: NodeId,
    expected: TypeId, reports: mut<Reports>, access: ResultMode): boolean {
    const statement = syntax.kind(node).same(formReturn) || syntax.kind(node).same(formYield);
    const bare = statement && syntax.childCount(node) === 0;
    const value = statement && !bare ? syntax.child(node, 0) : node;
    const actual = bare ? headers.editTypes().primitive(kindVoid) : builder.actionType(value);
    if (actual === null) return false;
    if (!builder.fit(syntax, headers, value, expected, actual, access, reports)) {
        if (!reports.stopped()) {
            reports.report(Finding.mismatch(issueBODY02, syntax.span(value), syntax.span(annotation),
                typeName(headers.types().kind(expected)), typeName(headers.types().kind(actual))));
        }
        return false;
    }
    return true;
}

export function decide(syntax: Syntax, bindings: Bindings, headers: mut<Headers>, owner: DeclarationId, builder: mut<BodyBuilder>,
    visit: mut<Visit>, locals: mut<LocalFlow>, composed: owned<Branch | null>, reports: mut<Reports>): Action | null {
    const node = visit.node;
    const operator = visit.operator;
    if (operator !== null) {
        visit.prepareOperator(syntax, bindings, headers.types(), builder, reports);
        if (reports.stopped()) return null;
        return arithmetic(syntax, builder, headers, node, operator, visit.literals,
            visit.expected, visit.checked, visit.update, visit.candidates, locals, reports);
    }
    const kind = syntax.kind(node);
    if (kind.same(formWhile) || kind.same(formFor) || kind.same(formIf)) {
        const test = kind.same(formIf) ? syntax.child(node, 0) : syntax.loopTest(node);
        const result = headers.editTypes().primitive(kindVoid);
        if (test === null) return builder.output.ops.addBranch(result, new Branch(thenOnly, null));
        if (!condition(syntax, builder, headers.types(), test, reports)) return null;
        if (visit.blocked) return builder.output.ops.addBranch(result, new Branch(neitherArm, null));
        const edges = testEdges(syntax, builder, bindings.definition(owner), headers, test, move(composed), locals, reports);
        if (reports.stopped()) return null;
        return builder.output.ops.addBranch(result, edges === null ? new Branch(eitherArm, null) : move(edges));
    }
    if (kind.same(formTrueLiteral)) return evaluation(actTrue, headers.editTypes().primitive(kindBoolean));
    if (kind.same(formFalseLiteral)) return evaluation(actFalse, headers.editTypes().primitive(kindBoolean));
    if (kind.same(formStringLiteral)) return evaluation(actString, headers.editTypes().primitive(kindString));
    if (kind.same(formNullLiteral)) return evaluation(actAbsence, headers.editTypes().primitive(kindAbsence));
    if (kind.same(formConstruct)) return checkConstruction(syntax, bindings, headers, node, builder, visit.construction, visit.literals, reports);
    if (kind.same(formArrow)) return formClosure(syntax, bindings, headers, builder, node, visit.expected, visit.moving, reports);
    if (kind.same(formThis)) {
        return receiver(syntax, bindings, owner, headers, node, visit.position,
            visit.resultPosition, locals.writes, builder.preparation.trial(), reports);
    }
    if (kind.same(formIndex)) {
        return selectIndex(syntax, bindings, owner, headers, node, builder, locals,
            visit.position, visit.resultPosition, reports);
    }
    if (kind.same(formMember)) {
        return selectMember(syntax, bindings, owner, headers, node, builder, locals.writes, visit, reports);
    }
    if (kind.same(formLet) || kind.same(formConst) || kind.same(formUsing) || kind.same(formUninitializedLet)) {
        return declareLocal(syntax, bindings, headers, builder, node, reports);
    }
    if (kind.same(formAssign)) {
        const site = syntax.ungroup(syntax.child(node, 0));
        const place = builder.action(site);
        if (place !== null && place.kind.same(actParameterPlace)) {
            const right = syntax.child(node, 1);
            const source = builder.actionType(right);
            if (source === null) return null;
            const destination = place.type;
            const parameter = builder.output.ops.parameter.get(place).parameter;
            const storage = builder.output.ops.parameter.get(place).storage;
            const binding = syntax.parameter(bindings.definition(owner), parameter);
            if (!builder.fit(syntax, headers, right, destination, source, valueMode, reports)) {
                if (!reports.stopped()) reports.report(Finding.mismatch(issueBODY02, syntax.span(right),
                    syntax.span(binding), typeName(headers.types().kind(destination)), typeName(headers.types().kind(source))));
                return null;
            }
            if (headers.types().parameterAccess(headers.callableType(syntax, owner), parameter).owned()
                && !locals.writes.availableRoot(binding, storage, syntax.span(node), reports)) return null;
            const state = locals.writes.installLocal(binding, true);
            const action = state.empty() ? actInitializeParameter : state.partial() ? actConditionalParameterWrite : actReplaceParameter;
            if (!locals.writes.invalidateBinding(binding, storage, syntax.span(node), reports)) return null;
            return builder.output.ops.addParameterAccess(action, headers.editTypes().primitive(kindVoid), parameter, storage);
        }
        return place !== null && place.kind.same(actLocalPlace) ? locals.assign(syntax, headers, builder, node, site, reports)
            : assignProjection(syntax, bindings, headers, node, builder, locals.writes, reports);
    }
    if (kind.same(formValueName)) return name(syntax, bindings, owner, headers, builder, visit, locals, reports);
    if (kind.same(formGroupedExpression)) {
        if (visit.candidates !== null) return null;
        const pending = visit.literals === null ? null : visit.literals.choice(0);
        if (pending !== null) {
            visit.deferred = pending;
            return null;
        }
        const child = builder.action(syntax.child(node, 0));
        return child === null ? null : evaluation(actGroup, child.type);
    }
    if (kind.same(formLogicalNot) || kind.same(formLogicalAnd) || kind.same(formLogicalOr)) {
        return logical(syntax, builder, headers.editTypes(), visit, reports);
    }
    if (kind.same(formStrictEqual) || kind.same(formStrictNotEqual)) {
        return equality(syntax, bindings, builder, headers.editTypes(), node, reports);
    }
    if (kind.same(formCoalesce)) return coalesce(syntax, builder, headers, visit, reports);
    if (kind.same(formConditional)) return conditional(syntax, builder, headers, visit, reports);
    if (kind.same(formCall)) {
        if (visit.candidates !== null && visit.candidates.count() > 1
            && locals.writes.live() && locals.writes.openChoice(node) && visit.alternatives === null) {
            visit.alternatives = new Alternatives();
        }
        return checkCall(syntax, bindings, headers, owner, builder, node, visit.intrinsic, visit.candidates, visit.acknowledgement, visit.literals,
            visit.expected, visit.checked, visit.protectedOperation, visit.alternatives, locals, reports);
    }
    if (kind.same(formForUpdate) || kind.same(formExpressionStatement)) {
        return builder.action(syntax.child(node, 0)) === null ? null : evaluation(actDiscard, headers.editTypes().primitive(kindVoid));
    }
    if (kind.same(formThrow)) {
        const operand = syntax.child(node, 0);
        const error = headers.editTypes().errorType();
        return checkResult(syntax, builder, headers, node, operand, error, reports, valueMode)
            ? evaluation(actThrow, headers.editTypes().primitive(kindNever)) : null;
    }
    if (kind.same(formYield) || kind.same(formAwait)) {
        const definition = bindings.definition(owner);
        const modifier = syntax.functionModifier(definition);
        if (locals.arrow !== null || modifier === null || !modifier.permits(kind)) {
            reports.report(Finding.suspension(issueSUSPEND02, syntax.span(node), syntax.span(locals.arrow === null ? definition : locals.arrow.site)));
            return null;
        }
        if (kind.same(formYield)) {
            const element = headers.types().argument(headers.resultType(syntax, owner), 0);
            const annotation = headers.annotation(syntax, owner);
            return checkResult(syntax, builder, headers, annotation, node, element, reports, valueMode)
                ? builder.output.ops.addSuspension(actYield, headers.editTypes().primitive(kindVoid)) : null;
        }
        const child = syntax.child(node, 0);
        const task = builder.action(child);
        if (task === null) return null;
        if (headers.types().kind(task.type).same(kindNever)) return builder.output.ops.addSuspension(actAwait, task.type);
        if (!headers.types().kind(task.type).same(kindTask)) {
            reports.report(Finding.suspension(issueSUSPEND02, syntax.span(child), modifier.span));
            return null;
        }
        return builder.output.ops.addSuspension(actAwait, headers.types().argument(task.type, 0));
    }
    if (kind.same(formReturn)) {
        return evaluation(actReturn, locals.arrow === null ? headers.declaredBodyResult(syntax, owner) : locals.arrow.result);
    }
    throw new Error("Unexpected body operation");
}
