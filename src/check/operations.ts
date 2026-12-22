import { type Kind, type NumericDomain } from "../model/type-kinds.js";
import { actArithmetic, actArrayName, actArrayTarget, actArrowParameter, actArrowParameterName, actAwait, actBranch,
    actBreak, actCatchParameter, actCheckOverflow, actClassQualifier, actClosure, actCoalesce, actCompound,
    actComptime, actComptimeTarget, actConditional, actConditionalFieldWrite, actConstantRead, actConstruct,
    actContinue, actConversionTarget, actConvert, actCopyTarget, actDiscard, actExplicitCopy, actExplicitMove,
    actExternalCall, actExternalTarget, actExternalValue, actFieldPlace, actFieldRead, actFinFactory, actFinFrom,
    actFixedArrayElements, actFixedArrayZero, actFunctionTarget, actIndexPlace, actIndexRead, actMethodCall,
    actMethodName, actMethodTarget, actModuleConstant, actMoveClosure, actMoveTarget, actNumeric, actOperatorCall,
    actOperatorUpdate, actOrElse, actOverflowTarget, actParameterRead, actPatternTarget, actPayloadCopy,
    actPayloadRead, actReplaceField, actReplaceLocal, actReplaceParameter, actResourceBuild, actResourceCall,
    actResourceTarget, actSourceCall, actStaticRead, actThrow, actTry, actTypeTest, actUnsafe, actUnsafeTarget,
    actValueCall, actYield, type ActionKind } from "./action-kinds.js";
import { type BranchOutcome, type ExitReason, exitBreak, exitContinue } from "./control.js";
import { NodeList } from "../model/id-lists.js";
import type { Holding } from "./continuations.js";
import type { CapturePlan } from "./environment.js";
import { PairIndex } from "../platform/pair-index.js";
import { appendRow, createList, editRow, popRow, rowAt, rowCount, type List } from "../platform/list.js";
import type { ResultMode } from "../types/origins.js";
import { type ConstantValue, publishedConstant } from "../types/value.js";
import type { Span } from "../model/span.js";
import type { Place } from "./places.js";
import type { PassingMode, Partition, Environment } from "../types/formation.js";
import { convertIntegerModulo, convertPreserve, type CoreDeclaration, type CoreId, type ConversionRule } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { type ArithmeticPolicy, type NumericOperator, type SlotOperator, policy, modeExact, modeWrapping,
    modeChecked, modeIEEE } from "../model/operators.js";
import { Error, type borrow, type ImplicitlyCopyable, invalidRange, move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";

export function jumpKind(exit: ExitReason): ActionKind {
    if (exit.same(exitBreak)) return actBreak;
    if (exit.same(exitContinue)) return actContinue;
    throw new Error("Expected loop transfer");
}

export class Action implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly position: uint32;

    constructor(kind: ActionKind, type: TypeId, position: uint32) {
        this.kind = kind;
        this.type = type;
        this.position = position;
    }
}

export class Suspension {
    private active: boolean;
    private live: List<Holding> | null;

    constructor() {
        this.active = false;
        this.live = null;
    }

    reach(this: mut<Suspension>): void {
        if (this.active) throw new Error("Repeated suspension");
        this.active = true;
    }
    reached(): boolean { return this.active; }

    keep(this: mut<Suspension>, holding: Holding): void {
        if (!this.active) throw new Error("Holding on an unreachable suspension");
        if (this.live === null) this.live = createList<Holding>();
        appendRow(this.live, holding);
    }

    count(): uint32 { return this.live === null ? 0 : rowCount(this.live); }

    at(index: uint32): Holding {
        if (this.live === null) invalidRange("Invalid suspension holding");
        return rowAt(this.live, index);
    }
}

export class Jump implements ImplicitlyCopyable {
    readonly target: NodeId;

    constructor(target: NodeId) {
        this.target = target;
    }
}

export class Conditional {
    readonly outcome: BranchOutcome;

    constructor(outcome: BranchOutcome) {
        this.outcome = outcome;
    }
}

export class Coalesce {
    readonly present: TypeId;

    readonly outcome: BranchOutcome;

    constructor(present: TypeId, outcome: BranchOutcome) {
        this.outcome = outcome;
        this.present = present;
    }
}

export class Refinement {
    readonly place: Place;
    readonly whenTrue: TypeId;
    readonly whenFalse: TypeId;
    readonly trueProof: Span | null;
    readonly falseProof: Span | null;

    constructor(place: Place, whenTrue: TypeId, whenFalse: TypeId, trueProof: Span | null,
        falseProof: Span | null) {
        this.trueProof = trueProof;
        this.falseProof = falseProof;
        this.place = place;
        this.whenTrue = whenTrue;
        this.whenFalse = whenFalse;
    }
}

export class Refinements {
    private readonly first: Refinement;
    private additional: List<Refinement> | null;

    constructor(first: owned<Refinement>) {
        this.first = move(first);
        this.additional = null;
    }

    prepend(this: mut<Refinements>, fact: owned<Refinement>): void {
        if (this.additional === null) this.additional = createList<Refinement>();
        appendRow(this.additional, move(fact));
    }

    count(): uint32 { return this.additional === null ? 1 : rowCount(this.additional) + 1; }

    at(index: owned<uint32>): borrow<Refinement> {
        const extra: uint32 = this.additional === null ? 0 : rowCount(this.additional);
        if (index === extra) return this.first;
        if (this.additional === null || index > extra) invalidRange("Invalid branch fact");
        return rowAt(this.additional, extra - index - 1);
    }
}

export class Protection {
    readonly catches: boolean;
    readonly finalizes: boolean;
    readonly resumes: boolean;
    readonly continues: boolean;

    constructor(catches: boolean, finalizes: boolean, resumes: boolean, continues: boolean) {
        this.resumes = resumes;
        this.catches = catches;
        this.finalizes = finalizes;
        this.continues = continues;
    }
}

export class Branch {
    readonly outcome: BranchOutcome;
    readonly refinement: Refinements | null;

    constructor(outcome: BranchOutcome, refinement: owned<Refinements | null>) {
        this.refinement = move(refinement);
        this.outcome = outcome;
    }
}

export class StaticRead {
    readonly variable: TypeId;

    constructor(variable: TypeId) {
        this.variable = variable;
    }
}

export class ComptimeTarget implements ImplicitlyCopyable {
    readonly operation: CoreId;
    readonly type: TypeId;

    constructor(operation: CoreDeclaration, type: TypeId) {
        if (!operation.isComptimeOperation()) throw new Error("Invalid ComptimeOperation identity");
        this.operation = operation.id;
        this.type = type;
    }
}

export class Comptime {
    readonly target: ComptimeTarget;
    private contexts: PairIndex;
    private values: List<ConstantValue>;

    constructor(target: ComptimeTarget) {
        this.contexts = new PairIndex();
        this.values = createList<ConstantValue>();
        this.target = target;
    }

    resolvedCount(): uint32 { return rowCount(this.values); }

    ready(ordinal: uint32): ConstantValue | null {
        const slot = this.contexts.lookup(ordinal, 0);
        return slot === null ? null : rowAt(this.values, slot);
    }

    resolve(this: mut<Comptime>, ordinal: uint32, value: ConstantValue): void {
        if (this.contexts.insert(ordinal, 0, rowCount(this.values)) !== null) throw new Error("Repeated static evaluation");
        appendRow(this.values, publishedConstant(value));
    }
}

export class ModuleConstant {
    readonly value: ConstantValue;

    constructor(value: ConstantValue) {
        this.value = publishedConstant(value);
    }
}

export class ConstantRead {
    readonly declaration: DeclarationId;
    readonly definition: NodeId;
    owned: boolean;

    constructor(declaration: DeclarationId, definition: NodeId, owned: boolean) {
        this.declaration = declaration;
        this.definition = definition;
        this.owned = owned;
    }
}

export class Closure {
    captures: CapturePlan | null;
    readonly moving: boolean;

    constructor(moving: boolean) {
        this.captures = null;
        this.moving = moving;
    }
}

export class ArrowInput {
    readonly local: NodeId;
    readonly parameter: uint32;
    readonly access: PassingMode;

    constructor(local: NodeId, parameter: uint32, access: PassingMode) {
        this.local = local;
        this.parameter = parameter;
        this.access = access;
    }
}

export class LocalAction {
    readonly local: NodeId;
    readonly storage: TypeId;

    readonly access: ResultMode;

    constructor(local: NodeId, storage: TypeId, access: ResultMode) {
        this.access = access;
        this.storage = storage;
        this.local = local;
    }
}

export class MethodSelection implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly base: NodeId;
    readonly access: PassingMode | null;
    readonly bound: NodeId | null;
    readonly actuals: Environment | null;

    constructor(kind: ActionKind, type: TypeId, declaration: DeclarationId,
        base: NodeId, access: PassingMode | null, bound: NodeId | null, actuals: Environment | null) {
        this.actuals = actuals;
        this.bound = bound;
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.base = base;
        this.access = access;
    }

    mutatesReceiver(): boolean { return this.access !== null && this.access.mutable(); }
    takesReceiver(): boolean { return this.access !== null && this.access.owned(); }
}

export class MethodCall {
    resultCopy: boolean;
    readonly target: MethodSelection;

    constructor(target: MethodSelection) {
        this.resultCopy = false;
        if (!target.kind.same(actMethodTarget)) throw new Error("Missing method target");
        this.target = target;
    }
}

export class IndexSelection {
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly bounded: boolean;
    index: uint32 | null;

    constructor(storage: TypeId, place: Place | null, index: uint32 | null, bounded: boolean) {
        if (bounded && index !== null) throw new Error("Fin cannot supply an exact ordinal");
        this.bounded = bounded;
        this.storage = storage;
        this.place = place;
        this.index = index;
    }

    dynamic(): boolean { return !this.bounded && this.index === null; }
}

export class FieldSelection {
    readonly field: DeclarationId;
    readonly storage: TypeId;
    readonly place: Place | null;

    readonly installation: ResultMode;

    constructor(field: DeclarationId, storage: TypeId, place: Place | null, installation: ResultMode) {
        this.installation = installation;
        this.field = field;
        this.storage = storage;
        this.place = place;
    }
}

export class FieldAction {
    readonly field: DeclarationId;

    constructor(field: DeclarationId) {
        this.field = field;
    }
}

export class Initializer implements ImplicitlyCopyable {
    readonly declaration: DeclarationId;
    readonly signature: TypeId;

    constructor(declaration: DeclarationId, signature: TypeId) {
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class ResourceBuild implements ImplicitlyCopyable {
    readonly resource: CoreId;
    readonly resourceKind: Kind;
    readonly signature: TypeId;

    constructor(resource: CoreDeclaration, signature: TypeId) {
        this.resource = resource.id;
        this.resourceKind = resource.resourceKind();
        this.signature = signature;
    }
}

export class ResourceOperation implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 4) throw new Error("Unknown resource operation");
        this.code = code;
    }

    same(other: ResourceOperation): boolean { return this.code === other.code; }
}

export const resourceWeaken = new ResourceOperation(0);
export const resourceUpgrade = new ResourceOperation(1);
export const resourceLock = new ResourceOperation(2);
export const resourceLoad = new ResourceOperation(3);
export const resourceStore = new ResourceOperation(4);

export class ResourceTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly base: NodeId;
    readonly operation: ResourceOperation;

    constructor(type: TypeId, base: NodeId, operation: ResourceOperation) {
        this.type = type;
        this.base = base;
        this.operation = operation;
    }
}

export class ResourceCall {
    readonly target: ResourceTarget;

    constructor(target: ResourceTarget) {
        this.target = target;
    }
}

export class PayloadSelection implements ImplicitlyCopyable {
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly guard: NodeId | null;

    constructor(storage: TypeId, place: Place | null, guard: NodeId | null) {
        this.storage = storage;
        this.place = place;
        this.guard = guard;
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly collection: CoreId;
    readonly requiredExtent: uint32 | null;

    constructor(collection: CoreDeclaration, requiredExtent: uint32 | null) {
        if (!collection.isCollection() || collection.name !== "FixedArray") throw new Error("Expected fixed array");
        this.collection = collection.id;
        this.requiredExtent = requiredExtent;
    }
}

export class CollectionHead implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly collection: CoreId;

    constructor(kind: ActionKind, type: TypeId, collection: CoreDeclaration) {
        this.kind = kind;
        this.type = type;
        const array = kind.same(actArrayName) || kind.same(actArrayTarget);
        if (!collection.isCollection() || collection.name !== (array ? "FixedArray" : "Fin")) throw new Error("Wrong collection");
        this.collection = collection.id;
    }
}

export class FinFrom {
    readonly type: TypeId;
    readonly target: CollectionHead;

    constructor(type: TypeId, target: CollectionHead) {
        this.type = type;
        this.target = target;
    }
}

export class Construction implements ImplicitlyCopyable {
    readonly initializer: Initializer | null;

    constructor(initializer: Initializer | null) {
        this.initializer = initializer;
    }
}

export class SlotCall {
    resultCopy: boolean;
    readonly operator: NumericOperator;
    readonly declaration: DeclarationId;
    readonly signature: TypeId;
    readonly actuals: Environment | null;

    constructor(slot: SlotOperator, declaration: DeclarationId, signature: TypeId, actuals: Environment | null) {
        this.resultCopy = false;
        this.actuals = actuals;
        this.operator = slot.operation;
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class Arithmetic {
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(operator: NumericOperator, domain: NumericDomain, checked: boolean) {
        this.operator = operator;
        this.domain = domain;
        this.policy = policy(operator, domain, checked);
    }
}

export class OverflowAction implements ImplicitlyCopyable {
    readonly scope: CoreId;

    constructor(scope: CoreDeclaration) {
        if (!scope.isOverflowScope()) throw new Error("Expected overflow scope");
        this.scope = scope.id;
    }
}

export class NumericAction {
    readonly bits: NumericBits;

    constructor(bits: NumericBits) {
        this.bits = bits;
    }
}

export class ClassQualifier {
    readonly declaration: DeclarationId;

    constructor(declaration: DeclarationId) {
        this.declaration = declaration;
    }
}

export function evaluation(kind: ActionKind, type: TypeId): Action {
    if (!kind.between(actThrow, actDiscard)) throw new Error("Invalid evaluation");
    return new Action(kind, type, 0);
}

export class ParameterAccess {
    readonly parameter: uint32;
    readonly storage: TypeId;

    constructor(parameter: uint32, storage: TypeId) {
        this.storage = storage;
        this.parameter = parameter;
    }
}

export class NamedFunction implements ImplicitlyCopyable {
    readonly kind: ActionKind;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly slot: uint32;
    readonly actuals: Environment | null;

    constructor(kind: ActionKind, type: TypeId, declaration: DeclarationId, slot: uint32, actuals: Environment | null) {
        this.actuals = actuals;
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.slot = slot;
    }
}

export class PatternTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;
    readonly pattern: TypeId;

    constructor(signature: TypeId, operation: CoreDeclaration, pattern: TypeId) {
        this.type = signature;
        if (!operation.isPatternOperation()) throw new Error("Invalid PatternOperation identity");
        this.operation = operation.id;
        this.pattern = pattern;
    }
}

export class TypeTest {
    readonly target: PatternTarget;
    readonly partition: Partition;

    constructor(target: PatternTarget, partition: Partition) {
        this.partition = partition;
        this.target = target;
    }
}

export class MoveTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(type: TypeId, operation: CoreDeclaration) {
        this.type = type;
        if (!operation.isMoveOperation()) throw new Error("Invalid MoveOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitMove {
    readonly target: MoveTarget;
    readonly live: boolean;

    constructor(target: MoveTarget, live: boolean) {
        this.live = live;
        this.target = target;
    }
}

export class MoveClosure {
    readonly target: MoveTarget;

    constructor(target: MoveTarget) {
        this.target = target;
    }
}

export class CopyTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(signature: TypeId, operation: CoreDeclaration) {
        this.type = signature;
        if (!operation.isCopyOperation()) throw new Error("Invalid CopyOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitCopy {
    readonly target: CopyTarget;

    constructor(target: CopyTarget) {
        this.target = target;
    }
}

export class ConversionTarget implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly scalar: CoreId;
    readonly domain: NumericDomain;
    readonly rule: ConversionRule;

    constructor(signature: TypeId, scalar: CoreDeclaration, rule: ConversionRule) {
        this.rule = rule;
        this.type = signature;
        this.scalar = scalar.id;
        this.domain = scalar.domain();
    }
}

export class Conversion {
    readonly target: ConversionTarget;
    readonly policy: ArithmeticPolicy;

    constructor(target: ConversionTarget, checked: boolean) {
        this.target = target;
        this.policy = target.rule.same(convertIntegerModulo) ? (checked ? modeChecked : modeWrapping)
            : target.rule.same(convertPreserve) ? modeExact : modeIEEE;
    }
}

export class UnsafeAction implements ImplicitlyCopyable {
    readonly operation: CoreId;

    constructor(operation: CoreDeclaration) {
        if (!operation.isUnsafeOperation()) throw new Error("Invalid UnsafeOperation identity");
        this.operation = operation.id;
    }
}

export class ExternalCall {
    resultCopy: boolean;
    readonly target: NamedFunction;
    readonly acknowledgement: NodeId | null;

    constructor(target: NamedFunction, acknowledgement: NodeId | null) {
        this.resultCopy = false;
        this.target = target;
        if (!target.kind.same(actExternalTarget)) throw new Error("Missing external target");
        this.acknowledgement = acknowledgement;
    }
}

export class SourceCall {
    resultCopy: boolean;
    readonly target: NamedFunction;

    constructor(target: NamedFunction) {
        this.resultCopy = false;
        if (!target.kind.same(actFunctionTarget)) throw new Error("Missing source target");
        this.target = target;
    }
}

export class ValueCall {
    private exclusive: NodeList | null;
    resultCopy: boolean;
    readonly type: TypeId;
    readonly signature: TypeId;

    constructor(result: TypeId, signature: TypeId) {
        this.exclusive = null;
        this.resultCopy = false;
        this.type = result;
        this.signature = signature;
    }

    requireExclusive(this: mut<ValueCall>, site: NodeId): void {
        if (this.exclusive === null) this.exclusive = new NodeList();
        this.exclusive.append(site);
    }

    exclusiveCount(): uint32 { return this.exclusive === null ? 0 : this.exclusive.count(); }

    exclusiveAt(index: uint32): NodeId {
        if (this.exclusive === null) return invalidRange("No exclusive callable supplier");
        return this.exclusive.at(index);
    }
}

// The common header stays small. Only operations with a payload reserve a
// row in one of these typed columns. A projection borrows the stored row.
class Column<Value> {
    private readonly first: ActionKind;
    private readonly last: ActionKind;
    private rows: List<Value> | null;

    constructor(first: ActionKind, last: ActionKind) {
        this.first = first;
        this.last = last;
        this.rows = null;
    }

    accepts(kind: ActionKind): boolean { return kind.between(this.first, this.last); }

    prepare(this: mut<Column<Value>>, kind: owned<ActionKind>): mut<List<Value>> {
        if (!this.accepts(kind)) throw new Error("Wrong operation family");
        if (this.rows === null) this.rows = createList<Value>();
        return this.rows;
    }

    get(action: owned<Action>): borrow<Value> {
        if (this.rows === null || !this.accepts(action.kind)) throw new Error("Wrong operation projection");
        return rowAt(this.rows, action.position);
    }

    edit(this: mut<Column<Value>>, action: owned<Action>): mut<Value> {
        if (this.rows === null || !this.accepts(action.kind)) throw new Error("Wrong operation edit");
        return editRow(this.rows, action.position);
    }

    takeLast(this: mut<Column<Value>>): Value {
        if (this.rows === null) throw new Error("Missing operation column");
        return popRow(this.rows);
    }
}

function record<Value>(rows: mut<List<Value>>, history: mut<List<ActionKind>>, kind: ActionKind,
    type: TypeId, value: owned<Value>): Action {
    const position = rowCount(rows);
    appendRow(rows, move(value));
    appendRow(history, kind);
    return new Action(kind, type, position);
}

export class Actions {
    private history: List<ActionKind>;
    staticRead: Column<StaticRead>;
    comptimeTarget: Column<ComptimeTarget>;
    comptime: Column<Comptime>;
    constant: Column<ModuleConstant>;
    constantRead: Column<ConstantRead>;
    jump: Column<Jump>;
    qualifier: Column<ClassQualifier>;
    slot: Column<SlotCall>;
    coalesce: Column<Coalesce>;
    conditional: Column<Conditional>;
    test: Column<TypeTest>;
    patternTarget: Column<PatternTarget>;
    suspension: Column<Suspension>;
    resource: Column<ResourceBuild>;
    resourceTarget: Column<ResourceTarget>;
    resourceCall: Column<ResourceCall>;
    payload: Column<PayloadSelection>;
    array: Column<ArrayBuild>;
    collection: Column<CollectionHead>;
    finFrom: Column<FinFrom>;
    branch: Column<Branch>;
    protection: Column<Protection>;
    copyTarget: Column<CopyTarget>;
    explicitCopy: Column<ExplicitCopy>;
    moveTarget: Column<MoveTarget>;
    explicitMove: Column<ExplicitMove>;
    local: Column<LocalAction>;
    methodCall: Column<MethodCall>;
    method: Column<MethodSelection>;
    construction: Column<Construction>;
    fieldWrite: Column<FieldAction>;
    index: Column<IndexSelection>;
    field: Column<FieldSelection>;
    arithmetic: Column<Arithmetic>;
    overflow: Column<OverflowAction>;
    number: Column<NumericAction>;
    parameter: Column<ParameterAccess>;
    named: Column<NamedFunction>;
    sourceCall: Column<SourceCall>;
    externalCall: Column<ExternalCall>;
    unsafe: Column<UnsafeAction>;
    valueCall: Column<ValueCall>;
    conversionTarget: Column<ConversionTarget>;
    conversion: Column<Conversion>;
    arrow: Column<ArrowInput>;
    closure: Column<Closure>;
    moveClosure: Column<MoveClosure>;

    constructor() {
        this.history = createList<ActionKind>();
        this.staticRead = new Column<StaticRead>(actStaticRead, actStaticRead);
        this.comptimeTarget = new Column<ComptimeTarget>(actComptimeTarget, actComptimeTarget);
        this.comptime = new Column<Comptime>(actComptime, actComptime);
        this.constant = new Column<ModuleConstant>(actModuleConstant, actModuleConstant);
        this.constantRead = new Column<ConstantRead>(actConstantRead, actConstantRead);
        this.jump = new Column<Jump>(actBreak, actContinue);
        this.qualifier = new Column<ClassQualifier>(actClassQualifier, actClassQualifier);
        this.slot = new Column<SlotCall>(actOperatorCall, actOperatorUpdate);
        this.coalesce = new Column<Coalesce>(actCoalesce, actCoalesce);
        this.conditional = new Column<Conditional>(actConditional, actOrElse);
        this.test = new Column<TypeTest>(actTypeTest, actTypeTest);
        this.patternTarget = new Column<PatternTarget>(actPatternTarget, actPatternTarget);
        this.suspension = new Column<Suspension>(actAwait, actYield);
        this.resource = new Column<ResourceBuild>(actResourceBuild, actResourceBuild);
        this.resourceTarget = new Column<ResourceTarget>(actResourceTarget, actResourceTarget);
        this.resourceCall = new Column<ResourceCall>(actResourceCall, actResourceCall);
        this.payload = new Column<PayloadSelection>(actPayloadRead, actPayloadCopy);
        this.array = new Column<ArrayBuild>(actFixedArrayZero, actFixedArrayElements);
        this.collection = new Column<CollectionHead>(actArrayName, actFinFactory);
        this.finFrom = new Column<FinFrom>(actFinFrom, actFinFrom);
        this.branch = new Column<Branch>(actBranch, actBranch);
        this.protection = new Column<Protection>(actTry, actTry);
        this.copyTarget = new Column<CopyTarget>(actCopyTarget, actCopyTarget);
        this.explicitCopy = new Column<ExplicitCopy>(actExplicitCopy, actExplicitCopy);
        this.moveTarget = new Column<MoveTarget>(actMoveTarget, actMoveTarget);
        this.explicitMove = new Column<ExplicitMove>(actExplicitMove, actExplicitMove);
        this.local = new Column<LocalAction>(actCatchParameter, actReplaceLocal);
        this.methodCall = new Column<MethodCall>(actMethodCall, actMethodCall);
        this.method = new Column<MethodSelection>(actMethodTarget, actMethodName);
        this.construction = new Column<Construction>(actConstruct, actConstruct);
        this.fieldWrite = new Column<FieldAction>(actConditionalFieldWrite, actReplaceField);
        this.index = new Column<IndexSelection>(actIndexRead, actIndexPlace);
        this.field = new Column<FieldSelection>(actFieldRead, actFieldPlace);
        this.arithmetic = new Column<Arithmetic>(actArithmetic, actCompound);
        this.overflow = new Column<OverflowAction>(actOverflowTarget, actCheckOverflow);
        this.number = new Column<NumericAction>(actNumeric, actNumeric);
        this.parameter = new Column<ParameterAccess>(actParameterRead, actReplaceParameter);
        this.named = new Column<NamedFunction>(actExternalValue, actFunctionTarget);
        this.sourceCall = new Column<SourceCall>(actSourceCall, actSourceCall);
        this.externalCall = new Column<ExternalCall>(actExternalCall, actExternalCall);
        this.unsafe = new Column<UnsafeAction>(actUnsafe, actUnsafeTarget);
        this.valueCall = new Column<ValueCall>(actValueCall, actValueCall);
        this.conversionTarget = new Column<ConversionTarget>(actConversionTarget, actConversionTarget);
        this.conversion = new Column<Conversion>(actConvert, actConvert);
        this.arrow = new Column<ArrowInput>(actArrowParameter, actArrowParameterName);
        this.closure = new Column<Closure>(actClosure, actClosure);
        this.moveClosure = new Column<MoveClosure>(actMoveClosure, actMoveClosure);
    }

    // Preparation of a constructor precedes its operands. Publishing the
    // decision follows them. Undo payloads in reverse preparation order.
    commit(this: mut<Actions>): void {
        while (rowCount(this.history) !== 0) popRow(this.history);
    }

    mark(): uint32 { return rowCount(this.history); }

    rewind(this: mut<Actions>, mark: uint32): void {
        while (rowCount(this.history) > mark) {
            const kind = popRow(this.history);
            if (kind.between(actStaticRead, actOperatorUpdate)) {
                if (this.staticRead.accepts(kind)) this.staticRead.takeLast();
                else if (this.comptimeTarget.accepts(kind)) this.comptimeTarget.takeLast();
                else if (this.comptime.accepts(kind)) this.comptime.takeLast();
                else if (this.constant.accepts(kind)) this.constant.takeLast();
                else if (this.constantRead.accepts(kind)) this.constantRead.takeLast();
                else if (this.jump.accepts(kind)) this.jump.takeLast();
                else if (this.qualifier.accepts(kind)) this.qualifier.takeLast();
                else if (this.slot.accepts(kind)) this.slot.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.between(actCoalesce, actResourceCall)) {
                if (this.coalesce.accepts(kind)) this.coalesce.takeLast();
                else if (this.conditional.accepts(kind)) this.conditional.takeLast();
                else if (this.test.accepts(kind)) this.test.takeLast();
                else if (this.patternTarget.accepts(kind)) this.patternTarget.takeLast();
                else if (this.suspension.accepts(kind)) this.suspension.takeLast();
                else if (this.resource.accepts(kind)) this.resource.takeLast();
                else if (this.resourceTarget.accepts(kind)) this.resourceTarget.takeLast();
                else if (this.resourceCall.accepts(kind)) this.resourceCall.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.between(actPayloadRead, actExplicitCopy)) {
                if (this.payload.accepts(kind)) this.payload.takeLast();
                else if (this.array.accepts(kind)) this.array.takeLast();
                else if (this.collection.accepts(kind)) this.collection.takeLast();
                else if (this.finFrom.accepts(kind)) this.finFrom.takeLast();
                else if (this.branch.accepts(kind)) this.branch.takeLast();
                else if (this.protection.accepts(kind)) this.protection.takeLast();
                else if (this.copyTarget.accepts(kind)) this.copyTarget.takeLast();
                else if (this.explicitCopy.accepts(kind)) this.explicitCopy.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.between(actMoveTarget, actIndexPlace)) {
                if (this.moveTarget.accepts(kind)) this.moveTarget.takeLast();
                else if (this.explicitMove.accepts(kind)) this.explicitMove.takeLast();
                else if (this.local.accepts(kind)) this.local.takeLast();
                else if (this.methodCall.accepts(kind)) this.methodCall.takeLast();
                else if (this.method.accepts(kind)) this.method.takeLast();
                else if (this.construction.accepts(kind)) this.construction.takeLast();
                else if (this.fieldWrite.accepts(kind)) this.fieldWrite.takeLast();
                else if (this.index.accepts(kind)) this.index.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.between(actFieldRead, actExternalCall)) {
                if (this.field.accepts(kind)) this.field.takeLast();
                else if (this.arithmetic.accepts(kind)) this.arithmetic.takeLast();
                else if (this.overflow.accepts(kind)) this.overflow.takeLast();
                else if (this.number.accepts(kind)) this.number.takeLast();
                else if (this.parameter.accepts(kind)) this.parameter.takeLast();
                else if (this.named.accepts(kind)) this.named.takeLast();
                else if (this.sourceCall.accepts(kind)) this.sourceCall.takeLast();
                else if (this.externalCall.accepts(kind)) this.externalCall.takeLast();
                else throw new Error("Missing operation column");
            } else if (kind.between(actUnsafe, actMoveClosure)) {
                if (this.unsafe.accepts(kind)) this.unsafe.takeLast();
                else if (this.valueCall.accepts(kind)) this.valueCall.takeLast();
                else if (this.conversionTarget.accepts(kind)) this.conversionTarget.takeLast();
                else if (this.conversion.accepts(kind)) this.conversion.takeLast();
                else if (this.arrow.accepts(kind)) this.arrow.takeLast();
                else if (this.closure.accepts(kind)) this.closure.takeLast();
                else if (this.moveClosure.accepts(kind)) this.moveClosure.takeLast();
                else throw new Error("Missing operation column");
            } else throw new Error("Unrecorded operation");
        }
    }

    addStaticRead(this: mut<Actions>, type: TypeId, variable: TypeId): Action {
        return record(this.staticRead.prepare(actStaticRead), this.history, actStaticRead, type, new StaticRead(variable));
    }

    addComptimeTarget(this: mut<Actions>, value: owned<ComptimeTarget>): Action {
        const type = value.type;
        return record(this.comptimeTarget.prepare(actComptimeTarget), this.history, actComptimeTarget, type, move(value));
    }

    addComptime(this: mut<Actions>, target: ComptimeTarget): Action {
        return record(this.comptime.prepare(actComptime), this.history, actComptime, target.type, new Comptime(target));
    }

    addModuleConstant(this: mut<Actions>, type: TypeId, value: ConstantValue): Action {
        return record(this.constant.prepare(actModuleConstant), this.history, actModuleConstant, type, new ModuleConstant(value));
    }

    addConstantRead(this: mut<Actions>, type: TypeId, declaration: DeclarationId, definition: NodeId, owned: boolean): Action {
        return record(this.constantRead.prepare(actConstantRead), this.history, actConstantRead, type,
            new ConstantRead(declaration, definition, owned));
    }

    addJump(this: mut<Actions>, reason: ExitReason, type: TypeId, target: NodeId): Action {
        const kind = jumpKind(reason);
        return record(this.jump.prepare(kind), this.history, kind, type, new Jump(target));
    }

    addClassQualifier(this: mut<Actions>, type: TypeId, declaration: DeclarationId): Action {
        return record(this.qualifier.prepare(actClassQualifier), this.history, actClassQualifier, type, new ClassQualifier(declaration));
    }

    addSlotCall(this: mut<Actions>, kind: ActionKind, type: TypeId, slot: SlotOperator,
        declaration: DeclarationId, signature: TypeId, actuals: Environment | null): Action {
        return record(this.slot.prepare(kind), this.history, kind, type, new SlotCall(slot, declaration, signature, actuals));
    }

    addCoalesce(this: mut<Actions>, result: TypeId, present: TypeId, outcome: BranchOutcome): Action {
        return record(this.coalesce.prepare(actCoalesce), this.history, actCoalesce, result, new Coalesce(present, outcome));
    }

    addConditional(this: mut<Actions>, kind: ActionKind, type: TypeId, outcome: BranchOutcome): Action {
        return record(this.conditional.prepare(kind), this.history, kind, type, new Conditional(outcome));
    }

    addTypeTest(this: mut<Actions>, type: TypeId, target: PatternTarget, partition: Partition): Action {
        return record(this.test.prepare(actTypeTest), this.history, actTypeTest, type, new TypeTest(target, partition));
    }

    addPatternTarget(this: mut<Actions>, value: owned<PatternTarget>): Action {
        const type = value.type;
        return record(this.patternTarget.prepare(actPatternTarget), this.history, actPatternTarget, type, move(value));
    }

    addSuspension(this: mut<Actions>, kind: ActionKind, type: TypeId): Action {
        return record(this.suspension.prepare(kind), this.history, kind, type, new Suspension());
    }

    addResourceBuild(this: mut<Actions>, type: TypeId, resource: CoreDeclaration, signature: TypeId): Action {
        return record(this.resource.prepare(actResourceBuild), this.history, actResourceBuild, type, new ResourceBuild(resource, signature));
    }

    addResourceTarget(this: mut<Actions>, value: owned<ResourceTarget>): Action {
        const type = value.type;
        return record(this.resourceTarget.prepare(actResourceTarget), this.history, actResourceTarget, type, move(value));
    }

    addResourceCall(this: mut<Actions>, type: TypeId, target: ResourceTarget): Action {
        return record(this.resourceCall.prepare(actResourceCall), this.history, actResourceCall, type, new ResourceCall(target));
    }

    addPayloadSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, storage: TypeId,
        place: Place | null, guard: NodeId | null): Action {
        return record(this.payload.prepare(kind), this.history, kind, type, new PayloadSelection(storage, place, guard));
    }

    addArrayBuild(this: mut<Actions>, type: TypeId, collection: CoreDeclaration, requiredExtent: uint32 | null): Action {
        const kind = requiredExtent === null || requiredExtent === 0 ? actFixedArrayZero : actFixedArrayElements;
        return record(this.array.prepare(kind), this.history, kind, type, new ArrayBuild(collection, requiredExtent));
    }

    addCollectionHead(this: mut<Actions>, value: owned<CollectionHead>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.collection.prepare(kind), this.history, kind, type, move(value));
    }

    addFinFrom(this: mut<Actions>, value: owned<FinFrom>): Action {
        const type = value.type;
        return record(this.finFrom.prepare(actFinFrom), this.history, actFinFrom, type, move(value));
    }

    addBranch(this: mut<Actions>, type: TypeId, value: owned<Branch>): Action {
        return record(this.branch.prepare(actBranch), this.history, actBranch, type, move(value));
    }

    addProtection(this: mut<Actions>, type: TypeId, catches: boolean, finalizes: boolean, resumes: boolean, continues: boolean): Action {
        return record(this.protection.prepare(actTry), this.history, actTry, type, new Protection(catches, finalizes, resumes, continues));
    }

    addCopyTarget(this: mut<Actions>, value: owned<CopyTarget>): Action {
        const type = value.type;
        return record(this.copyTarget.prepare(actCopyTarget), this.history, actCopyTarget, type, move(value));
    }

    addExplicitCopy(this: mut<Actions>, type: TypeId, target: CopyTarget): Action {
        return record(this.explicitCopy.prepare(actExplicitCopy), this.history, actExplicitCopy, type, new ExplicitCopy(target));
    }

    addMoveTarget(this: mut<Actions>, value: owned<MoveTarget>): Action {
        const type = value.type;
        return record(this.moveTarget.prepare(actMoveTarget), this.history, actMoveTarget, type, move(value));
    }

    addExplicitMove(this: mut<Actions>, target: MoveTarget, live: boolean): Action {
        return record(this.explicitMove.prepare(actExplicitMove), this.history, actExplicitMove, target.type, new ExplicitMove(target, live));
    }

    addLocalAction(this: mut<Actions>, kind: ActionKind, type: TypeId, local: NodeId, storage: TypeId, access: ResultMode): Action {
        return record(this.local.prepare(kind), this.history, kind, type, new LocalAction(local, storage, access));
    }

    addMethodCall(this: mut<Actions>, type: TypeId, target: MethodSelection): Action {
        return record(this.methodCall.prepare(actMethodCall), this.history, actMethodCall, type, new MethodCall(target));
    }

    addMethodSelection(this: mut<Actions>, value: owned<MethodSelection>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.method.prepare(kind), this.history, kind, type, move(value));
    }

    addConstruction(this: mut<Actions>, type: TypeId, initializer: Initializer | null): Action {
        return record(this.construction.prepare(actConstruct), this.history, actConstruct, type, new Construction(initializer));
    }

    addFieldAction(this: mut<Actions>, kind: ActionKind, type: TypeId, field: DeclarationId): Action {
        return record(this.fieldWrite.prepare(kind), this.history, kind, type, new FieldAction(field));
    }

    addIndexSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, storage: TypeId, place: Place | null,
        index: uint32 | null, bounded: boolean): Action {
        return record(this.index.prepare(kind), this.history, kind, type, new IndexSelection(storage, place, index, bounded));
    }

    addFieldSelection(this: mut<Actions>, kind: ActionKind, type: TypeId, field: DeclarationId, storage: TypeId, place: Place | null,
        installation: ResultMode): Action {
        return record(this.field.prepare(kind), this.history, kind, type, new FieldSelection(field, storage, place, installation));
    }

    addArithmetic(this: mut<Actions>, kind: ActionKind, operator: NumericOperator, domain: NumericDomain, type: TypeId, checked: boolean): Action {
        return record(this.arithmetic.prepare(kind), this.history, kind, type, new Arithmetic(operator, domain, checked));
    }

    addOverflowAction(this: mut<Actions>, kind: ActionKind, scope: CoreDeclaration, type: TypeId): Action {
        return record(this.overflow.prepare(kind), this.history, kind, type, new OverflowAction(scope));
    }

    addNumericAction(this: mut<Actions>, type: TypeId, bits: NumericBits): Action {
        return record(this.number.prepare(actNumeric), this.history, actNumeric, type, new NumericAction(bits));
    }

    addParameterAccess(this: mut<Actions>, kind: ActionKind, type: TypeId, parameter: uint32, storage: TypeId): Action {
        return record(this.parameter.prepare(kind), this.history, kind, type, new ParameterAccess(parameter, storage));
    }

    addNamedFunction(this: mut<Actions>, value: owned<NamedFunction>): Action {
        const kind = value.kind;
        const type = value.type;
        return record(this.named.prepare(kind), this.history, kind, type, move(value));
    }

    addSourceCall(this: mut<Actions>, result: TypeId, target: NamedFunction): Action {
        return record(this.sourceCall.prepare(actSourceCall), this.history, actSourceCall, result, new SourceCall(target));
    }

    addExternalCall(this: mut<Actions>, type: TypeId, target: NamedFunction, acknowledgement: NodeId | null): Action {
        return record(this.externalCall.prepare(actExternalCall), this.history, actExternalCall, type, new ExternalCall(target, acknowledgement));
    }

    addUnsafeAction(this: mut<Actions>, kind: ActionKind, type: TypeId, operation: CoreDeclaration): Action {
        return record(this.unsafe.prepare(kind), this.history, kind, type, new UnsafeAction(operation));
    }

    addValueCall(this: mut<Actions>, value: owned<ValueCall>): Action {
        const type = value.type;
        return record(this.valueCall.prepare(actValueCall), this.history, actValueCall, type, move(value));
    }

    addConversionTarget(this: mut<Actions>, value: owned<ConversionTarget>): Action {
        const type = value.type;
        return record(this.conversionTarget.prepare(actConversionTarget), this.history, actConversionTarget, type, move(value));
    }

    addConversion(this: mut<Actions>, result: TypeId, target: ConversionTarget, checked: boolean): Action {
        return record(this.conversion.prepare(actConvert), this.history, actConvert, result, new Conversion(target, checked));
    }

    addArrowInput(this: mut<Actions>, kind: ActionKind, type: TypeId, local: NodeId,
        parameter: uint32, access: PassingMode): Action {
        return record(this.arrow.prepare(kind), this.history, kind, type, new ArrowInput(local, parameter, access));
    }

    addClosure(this: mut<Actions>, type: TypeId, moving: boolean): Action {
        return record(this.closure.prepare(actClosure), this.history, actClosure, type, new Closure(moving));
    }

    addMoveClosure(this: mut<Actions>, target: MoveTarget): Action {
        return record(this.moveClosure.prepare(actMoveClosure), this.history, actMoveClosure, target.type, new MoveClosure(target));
    }

    functionTarget(action: owned<Action>): borrow<NamedFunction> {
        if (action.kind.same(actSourceCall)) return this.sourceCall.get(action).target;
        if (action.kind.same(actExternalCall)) return this.externalCall.get(action).target;
        return this.named.get(action);
    }

    targetType(action: Action): TypeId {
        if (action.kind.same(actMethodCall)) return this.methodCall.get(action).target.type;
        if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall)) return this.functionTarget(action).type;
        if (action.kind.same(actResourceCall)) return this.resourceCall.get(action).target.type;
        if (action.kind.same(actFinFrom)) return this.finFrom.get(action).target.type;
        if (action.kind.same(actTypeTest)) return this.test.get(action).target.type;
        if (action.kind.same(actExplicitCopy)) return this.explicitCopy.get(action).target.type;
        if (action.kind.same(actConvert)) return this.conversion.get(action).target.type;
        if (action.kind.same(actComptime)) return this.comptime.get(action).target.type;
        if (action.kind.same(actExplicitMove)) return this.explicitMove.get(action).target.type;
        if (action.kind.same(actMoveClosure)) return this.moveClosure.get(action).target.type;
        throw new Error("Missing operation target");
    }

    coreOperation(action: Action): CoreId {
        if (this.unsafe.accepts(action.kind)) return this.unsafe.get(action).operation;
        if (action.kind.same(actCopyTarget)) return this.copyTarget.get(action).operation;
        if (action.kind.same(actMoveTarget)) return this.moveTarget.get(action).operation;
        if (action.kind.same(actPatternTarget)) return this.patternTarget.get(action).operation;
        if (action.kind.same(actComptimeTarget)) return this.comptimeTarget.get(action).operation;
        if (action.kind.same(actComptime)) return this.comptime.get(action).target.operation;
        if (action.kind.same(actTypeTest)) return this.test.get(action).target.operation;
        if (action.kind.same(actExplicitMove)) return this.explicitMove.get(action).target.operation;
        if (action.kind.same(actMoveClosure)) return this.moveClosure.get(action).target.operation;
        if (action.kind.same(actExplicitCopy)) return this.explicitCopy.get(action).target.operation;
        throw new Error("Missing core operation");
    }

    storageOf(action: Action): TypeId {
        if (this.local.accepts(action.kind)) return this.local.get(action).storage;
        if (this.parameter.accepts(action.kind)) return this.parameter.get(action).storage;
        if (this.field.accepts(action.kind)) return this.field.get(action).storage;
        if (this.index.accepts(action.kind)) return this.index.get(action).storage;
        if (this.payload.accepts(action.kind)) return this.payload.get(action).storage;
        throw new Error("Operation has no storage");
    }

    placeOf(action: Action): Place | null {
        if (this.field.accepts(action.kind)) return this.field.get(action).place;
        if (this.index.accepts(action.kind)) return this.index.get(action).place;
        if (this.payload.accepts(action.kind)) return this.payload.get(action).place;
        throw new Error("Operation has no place");
    }

    resultCopyOf(action: Action): boolean {
        if (this.sourceCall.accepts(action.kind)) return this.sourceCall.get(action).resultCopy;
        if (this.methodCall.accepts(action.kind)) return this.methodCall.get(action).resultCopy;
        if (this.externalCall.accepts(action.kind)) return this.externalCall.get(action).resultCopy;
        if (this.valueCall.accepts(action.kind)) return this.valueCall.get(action).resultCopy;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).resultCopy;
        throw new Error("Operation has no resultCopy");
    }

    parameterOf(action: Action): uint32 {
        if (this.parameter.accepts(action.kind)) return this.parameter.get(action).parameter;
        if (this.arrow.accepts(action.kind)) return this.arrow.get(action).parameter;
        throw new Error("Operation has no parameter");
    }

    outcomeOf(action: Action): BranchOutcome {
        if (this.conditional.accepts(action.kind)) return this.conditional.get(action).outcome;
        if (this.branch.accepts(action.kind)) return this.branch.get(action).outcome;
        if (this.coalesce.accepts(action.kind)) return this.coalesce.get(action).outcome;
        throw new Error("Operation has no outcome");
    }

    actualsOf(action: Action): Environment | null {
        if (this.named.accepts(action.kind)) return this.named.get(action).actuals;
        if (this.method.accepts(action.kind)) return this.method.get(action).actuals;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).actuals;
        throw new Error("Operation has no actuals");
    }

    signatureOf(action: Action): TypeId {
        if (this.slot.accepts(action.kind)) return this.slot.get(action).signature;
        if (this.valueCall.accepts(action.kind)) return this.valueCall.get(action).signature;
        if (this.resource.accepts(action.kind)) return this.resource.get(action).signature;
        throw new Error("Operation has no signature");
    }

    localOf(action: Action): NodeId {
        if (this.local.accepts(action.kind)) return this.local.get(action).local;
        if (this.arrow.accepts(action.kind)) return this.arrow.get(action).local;
        throw new Error("Operation has no local");
    }

    fieldOf(action: Action): DeclarationId {
        if (this.field.accepts(action.kind)) return this.field.get(action).field;
        if (this.fieldWrite.accepts(action.kind)) return this.fieldWrite.get(action).field;
        throw new Error("Operation has no field");
    }

    policyOf(action: Action): ArithmeticPolicy {
        if (this.arithmetic.accepts(action.kind)) return this.arithmetic.get(action).policy;
        if (this.conversion.accepts(action.kind)) return this.conversion.get(action).policy;
        throw new Error("Operation has no policy");
    }

    collectionOf(action: Action): CoreId {
        if (this.collection.accepts(action.kind)) return this.collection.get(action).collection;
        if (this.array.accepts(action.kind)) return this.array.get(action).collection;
        throw new Error("Operation has no collection");
    }

    operatorOf(action: Action): NumericOperator {
        if (this.arithmetic.accepts(action.kind)) return this.arithmetic.get(action).operator;
        if (this.slot.accepts(action.kind)) return this.slot.get(action).operator;
        throw new Error("Operation has no operator");
    }
}

export function sourceDeclaration(ops: Actions, action: Action): DeclarationId | null {
    if (action.kind.same(actSourceCall)) return ops.sourceCall.get(action).target.declaration;
    if (action.kind.same(actMethodCall)) return ops.methodCall.get(action).target.declaration;
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)) return ops.slot.get(action).declaration;
    if (action.kind.same(actConstruct)) {
        const initializer = ops.construction.get(action).initializer;
        if (initializer !== null) return initializer.declaration;
    }
    return null;
}

export function selectedTypeArguments(ops: Actions, action: Action): Environment | null {
    if (action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)
        || action.kind.same(actMethodTarget) || action.kind.same(actMethodName)
        || action.kind.same(actFunctionTarget) || action.kind.same(actExternalTarget)) return ops.actualsOf(action);
    if (action.kind.same(actSourceCall) || action.kind.same(actExternalCall)) return ops.functionTarget(action).actuals;
    if (action.kind.same(actMethodCall)) return ops.methodCall.get(action).target.actuals;
    throw new Error("No named selection");
}

export function selectedSignature(ops: Actions, action: Action): TypeId | null {
    if (action.kind.same(actFinFrom) || action.kind.same(actMethodCall) || action.kind.same(actSourceCall)
        || action.kind.same(actResourceCall) || action.kind.same(actExternalCall) || action.kind.same(actTypeTest)
        || action.kind.same(actExplicitCopy) || action.kind.same(actConvert)) {
        return ops.targetType(action);
    }
    if (action.kind.same(actConstruct)) {
        const initializer = ops.construction.get(action).initializer;
        return initializer === null ? null : initializer.signature;
    }
    if (action.kind.same(actResourceBuild) || action.kind.same(actOperatorCall) || action.kind.same(actOperatorUpdate)
        || action.kind.same(actValueCall)) {
        return ops.signatureOf(action);
    }
    return null;
}
