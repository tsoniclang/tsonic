import { type SyntaxForm, formBreak, formContinue, formDecorator, formPrivate, formPublic, formReadonly, formStatic } from "../syntax/forms.js";
import { NodeList } from "../model/id-lists.js";
import type { Holding } from "./continuations.js";
import type { CapturePlan } from "./environment.js";
import { PairIndex } from "../platform/pair-index.js";
import { appendRow, createList, rowAt, rowCount, type List } from "../platform/list.js";
import type { ResultMode } from "../types/origins.js";
import { type ConstantValue, publishedConstant } from "../types/value.js";
import type { Span } from "../model/span.js";
import type { Place } from "./places.js";
import type { PassingMode, Partition, Environment } from "../types/formation.js";
import type { CoreDeclaration, CoreId, ConversionRule, NumericKind, ResourceKind } from "../model/core.js";
import type { DeclarationId, NodeId, TypeId } from "../model/ids.js";
import { type ArithmeticPolicy, type NumericOperator, type SlotOperator, policy, modeExact, modeWrapping,
    modeChecked, modeIEEE } from "../model/operators.js";
import { Error, type borrow, type ImplicitlyCopyable, invalidRange, type mut, type owned, type uint32 } from "../platform/core.js";
import type { NumericBits } from "../platform/bits.js";

type CallableUse = "Method" | "MethodTemplate" | "StaticMethod" | "StaticMethodTemplate"
    | "Constructor" | "ConstructorTemplate" | "Function" | "FunctionTemplate";
export type DeclarationUse = "ExternalFunction" | "Interface" | "Requirement" | "Field" | "Class" | "TypeAlias" | CallableUse;
export type HeaderUse = "StaticArgument" | "StaticBound" | "Magnitude" | "OperatorKey" | "OperatorBase" | "ConstructorBound" | "ArityLiteral" | "ConstraintApplication" | "TypeArguments" | "Implements" | DeclarationUse | "ReceiverParameter" | "ReceiverName" | "Static" | "Private" | "Public" | "Readonly" | "Decorator" | "DecoratorName" | "DefiningName" | "Parameter" | "ParameterName" | "Annotation" | "Block"
    | "OriginTerm" | "SignatureInput" | "SignatureName" | "TypeName" | "TypeHead"
    | "TypeParameters" | "TypeParameter" | "TypeParameterName";

export type ReturnKind = "Return";
export type JumpKind = "Break" | "Continue";
export function jumpKind(form: SyntaxForm): JumpKind | null {
    if (form.same(formBreak)) return "Break";
    if (form.same(formContinue)) return "Continue";
    return null;
}

export function modifierUse(form: SyntaxForm): HeaderUse {
    if (form.same(formDecorator)) return "Decorator";
    if (form.same(formPrivate)) return "Private";
    if (form.same(formPublic)) return "Public";
    if (form.same(formReadonly)) return "Readonly";
    if (form.same(formStatic)) return "Static";
    throw new Error("Unexpected modifier");
}

type Evaluation = "Throw" | "Catch" | "Finally" | "ResourceName" | "ResourceConstructor" | "OperationName" | "PayloadName" | "ReplacePayload" | "Acknowledgement" | "ReplaceIndex" | "TypeName" | "StaticArgument" | "ReceiverCopy" | "Receiver" | "ConstructorTarget" | "ConstructorName" | "LiteralSign" | "True" | "False" | "String" | "Absence" | "Group" | "Not"
    | "Equal" | "NotEqual" | ReturnKind | "Discard";
type FieldUse = "ConditionalFieldWrite" | "FieldName" | "InitializeField" | "ReplaceField";
type Projection = "FieldRead" | "FieldCopy" | "FieldPlace";
type LocalUse = "CatchParameter" | "ConditionalLocalWrite" | "LocalName" | "DeclareLocal" | "BindLocal" | "LocalRead" | "LocalCopy" | "LocalPlace" | "InitializeLocal" | "ReplaceLocal";
type Access = "ParameterRead" | "ParameterCopy" | "ParameterPlace"
    | "InitializeParameter" | "ConditionalParameterWrite" | "ReplaceParameter";
type NamedUse = "ExternalValue" | "ExternalTarget" | "FunctionValue" | "FunctionTarget";
export type ActionKind = Action["kind"];
export type UseKind = HeaderUse | ActionKind;
export type ExitKind = "Throw" | "Close" | JumpKind | "Normal" | ReturnKind | "NoReturn";
export type Action = StaticRead | ComptimeTarget | Comptime | ModuleConstant | ConstantRead | Jump | ClassQualifier | SlotCall | Coalesce | Conditional | TypeTest | PatternTarget
    | Suspension | ResourceBuild | ResourceTarget | ResourceCall | PayloadSelection
    | ArrayBuild | CollectionHead | FinFrom
    | Branch | Protection | CopyTarget | ExplicitCopy | MoveTarget | ExplicitMove | LocalAction | MethodCall | MethodSelection | Construction | FieldAction
    | IndexSelection | FieldSelection | Arithmetic | OverflowAction | NumericAction | EvaluationAction | ParameterAccess | NamedFunction
    | SourceCall | ExternalCall | UnsafeAction | ValueCall | ConversionTarget | Conversion | ArrowInput | Closure | MoveClosure;

export type BranchOutcome = "Then" | "Else" | "Either" | "Neither";

type SuspensionKind = "Await" | "Yield";

export class Suspension {
    readonly kind: SuspensionKind;
    readonly type: TypeId;
    private active: boolean;
    private live: List<Holding> | null;

    constructor(kind: SuspensionKind, type: TypeId) {
        this.active = false;
        this.live = null;
        this.kind = kind;
        this.type = type;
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
    readonly kind: JumpKind;
    readonly type: TypeId;
    readonly target: NodeId;

    constructor(kind: JumpKind, type: TypeId, target: NodeId) {
        this.kind = kind;
        this.type = type;
        this.target = target;
    }
}

export class Conditional {
    readonly kind: "Conditional" | "AndThen" | "OrElse";
    readonly type: TypeId;
    readonly outcome: BranchOutcome;

    constructor(kind: "Conditional" | "AndThen" | "OrElse", type: TypeId, outcome: BranchOutcome) {
        this.kind = kind;
        this.type = type;
        this.outcome = outcome;
    }
}

export class Coalesce {
    readonly kind: "Coalesce";
    readonly type: TypeId;
    readonly present: TypeId;

    readonly outcome: BranchOutcome;

    constructor(result: TypeId, present: TypeId, outcome: BranchOutcome) {
        this.kind = "Coalesce";
        this.outcome = outcome;
        this.type = result;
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
        this.first = first;
        this.additional = null;
    }

    prepend(this: mut<Refinements>, fact: owned<Refinement>): void {
        if (this.additional === null) this.additional = createList<Refinement>();
        appendRow(this.additional, fact);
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
    readonly kind: "Try";
    readonly type: TypeId;
    readonly catches: boolean;
    readonly finalizes: boolean;
    readonly resumes: boolean;
    readonly continues: boolean;

    constructor(type: TypeId, catches: boolean, finalizes: boolean, resumes: boolean, continues: boolean) {
        this.kind = "Try";
        this.resumes = resumes;
        this.type = type;
        this.catches = catches;
        this.finalizes = finalizes;
        this.continues = continues;
    }
}

export class Branch {
    readonly kind: "Branch";
    readonly type: TypeId;
    readonly outcome: BranchOutcome;
    readonly refinement: Refinements | null;

    constructor(type: TypeId, outcome: BranchOutcome, refinement: owned<Refinements | null>) {
        this.kind = "Branch";
        this.refinement = refinement;
        this.type = type;
        this.outcome = outcome;
    }
}

export class StaticRead {
    readonly kind: "StaticRead";
    readonly type: TypeId;
    readonly variable: TypeId;

    constructor(type: TypeId, variable: TypeId) {
        this.kind = "StaticRead";
        this.type = type;
        this.variable = variable;
    }
}

export class ComptimeTarget implements ImplicitlyCopyable {
    readonly kind: "ComptimeTarget";
    readonly operation: CoreId;
    readonly type: TypeId;

    constructor(operation: CoreDeclaration, type: TypeId) {
        this.kind = "ComptimeTarget";
        if (!operation.isComptimeOperation()) throw new Error("Invalid ComptimeOperation identity");
        this.operation = operation.id;
        this.type = type;
    }
}

export class Comptime {
    readonly kind: "Comptime";
    readonly target: ComptimeTarget;
    readonly type: TypeId;
    private contexts: PairIndex;
    private values: List<ConstantValue>;

    constructor(target: ComptimeTarget) {
        this.kind = "Comptime";
        this.contexts = new PairIndex();
        this.values = createList<ConstantValue>();
        this.target = target;
        this.type = target.type;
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
    readonly kind: "ModuleConstant";
    readonly type: TypeId;
    readonly value: ConstantValue;

    constructor(type: TypeId, value: ConstantValue) {
        this.kind = "ModuleConstant";
        this.type = type;
        this.value = publishedConstant(value);
    }
}

export class ConstantRead {
    readonly kind: "ConstantRead";
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly definition: NodeId;
    readonly owned: boolean;

    constructor(type: TypeId, declaration: DeclarationId, definition: NodeId, owned: boolean) {
        this.kind = "ConstantRead";
        this.type = type;
        this.declaration = declaration;
        this.definition = definition;
        this.owned = owned;
    }
}

export class Closure {
    captures: CapturePlan | null;
    readonly kind: "Closure";
    readonly type: TypeId;
    readonly moving: boolean;

    constructor(type: TypeId, moving: boolean) {
        this.captures = null;
        this.kind = "Closure";
        this.type = type;
        this.moving = moving;
    }
}

export class ArrowInput {
    readonly kind: "ArrowParameter" | "ArrowParameterName";
    readonly type: TypeId;
    readonly local: NodeId;
    readonly parameter: uint32;
    readonly access: PassingMode;

    constructor(kind: "ArrowParameter" | "ArrowParameterName", type: TypeId, local: NodeId,
        parameter: uint32, access: PassingMode) {
        this.kind = kind;
        this.type = type;
        this.local = local;
        this.parameter = parameter;
        this.access = access;
    }
}

export class LocalAction {
    readonly kind: LocalUse;
    readonly type: TypeId;
    readonly local: NodeId;
    readonly storage: TypeId;

    readonly access: ResultMode;

    constructor(kind: LocalUse, type: TypeId, local: NodeId, storage: TypeId, access: ResultMode) {
        this.access = access;
        this.storage = storage;
        this.kind = kind;
        this.type = type;
        this.local = local;
    }
}

export class MethodSelection implements ImplicitlyCopyable {
    readonly kind: "MethodTarget" | "MethodName";
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly base: NodeId;
    readonly access: PassingMode | null;
    readonly bound: NodeId | null;
    readonly actuals: Environment | null;

    constructor(kind: "MethodTarget" | "MethodName", type: TypeId, declaration: DeclarationId,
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
    readonly kind: "MethodCall";
    readonly type: TypeId;
    readonly target: MethodSelection;

    constructor(type: TypeId, target: MethodSelection) {
        this.resultCopy = false;
        this.kind = "MethodCall";
        if (target.kind !== "MethodTarget") throw new Error("Missing method target");
        this.type = type;
        this.target = target;
    }
}

export class IndexSelection {
    readonly kind: "IndexRead" | "IndexCopy" | "IndexPlace";
    readonly type: TypeId;
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly bounded: boolean;
    index: uint32 | null;

    constructor(kind: "IndexRead" | "IndexCopy" | "IndexPlace", type: TypeId, storage: TypeId, place: Place | null,
        index: uint32 | null, bounded: boolean) {
        if (bounded && index !== null) throw new Error("Fin cannot supply an exact ordinal");
        this.bounded = bounded;
        this.kind = kind;
        this.type = type;
        this.storage = storage;
        this.place = place;
        this.index = index;
    }

    dynamic(): boolean { return !this.bounded && this.index === null; }
}

export class FieldSelection {
    readonly kind: Projection;
    readonly type: TypeId;
    readonly field: DeclarationId;
    readonly storage: TypeId;
    readonly place: Place | null;

    readonly installation: ResultMode;

    constructor(kind: Projection, type: TypeId, field: DeclarationId, storage: TypeId, place: Place | null,
        installation: ResultMode) {
        this.installation = installation;
        this.kind = kind;
        this.type = type;
        this.field = field;
        this.storage = storage;
        this.place = place;
    }
}

export class FieldAction {
    readonly kind: FieldUse;
    readonly type: TypeId;
    readonly field: DeclarationId;

    constructor(kind: FieldUse, type: TypeId, field: DeclarationId) {
        this.kind = kind;
        this.type = type;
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
    readonly kind: "ResourceBuild";
    readonly type: TypeId;
    readonly resource: CoreId;
    readonly resourceKind: ResourceKind;
    readonly signature: TypeId;

    constructor(type: TypeId, resource: CoreDeclaration, signature: TypeId) {
        this.kind = "ResourceBuild";
        this.type = type;
        this.resource = resource.id;
        this.resourceKind = resource.resourceKind();
        this.signature = signature;
    }
}

export type ResourceOperation = "Weaken" | "Upgrade" | "Lock" | "Load" | "Store";

export class ResourceTarget implements ImplicitlyCopyable {
    readonly kind: "ResourceTarget";
    readonly type: TypeId;
    readonly base: NodeId;
    readonly operation: ResourceOperation;

    constructor(type: TypeId, base: NodeId, operation: ResourceOperation) {
        this.kind = "ResourceTarget";
        this.type = type;
        this.base = base;
        this.operation = operation;
    }
}

export class ResourceCall {
    readonly kind: "ResourceCall";
    readonly type: TypeId;
    readonly target: ResourceTarget;

    constructor(type: TypeId, target: ResourceTarget) {
        this.kind = "ResourceCall";
        this.type = type;
        this.target = target;
    }
}

export class PayloadSelection implements ImplicitlyCopyable {
    readonly kind: "PayloadRead" | "PayloadPlace" | "PayloadCopy";
    readonly type: TypeId;
    readonly storage: TypeId;
    readonly place: Place | null;
    readonly guard: NodeId | null;

    constructor(kind: "PayloadRead" | "PayloadPlace" | "PayloadCopy", type: TypeId, storage: TypeId,
        place: Place | null, guard: NodeId | null) {
        this.kind = kind;
        this.type = type;
        this.storage = storage;
        this.place = place;
        this.guard = guard;
    }
}

export class ArrayBuild implements ImplicitlyCopyable {
    readonly kind: "FixedArrayZero" | "FixedArrayElements";
    readonly type: TypeId;
    readonly collection: CoreId;
    readonly requiredExtent: uint32 | null;

    constructor(type: TypeId, collection: CoreDeclaration, requiredExtent: uint32 | null) {
        this.type = type;
        if (!collection.isCollection() || collection.name !== "FixedArray") throw new Error("Expected fixed array");
        this.collection = collection.id;
        this.requiredExtent = requiredExtent;
        this.kind = requiredExtent === null || requiredExtent === 0 ? "FixedArrayZero" : "FixedArrayElements";
    }
}

type CollectionRole = "ArrayName" | "ArrayTarget" | "FinQualifier" | "FinFactoryName" | "FinFactory";

export class CollectionHead implements ImplicitlyCopyable {
    readonly kind: CollectionRole;
    readonly type: TypeId;
    readonly collection: CoreId;

    constructor(kind: CollectionRole, type: TypeId, collection: CoreDeclaration) {
        this.kind = kind;
        this.type = type;
        const array = kind === "ArrayName" || kind === "ArrayTarget";
        if (!collection.isCollection() || collection.name !== (array ? "FixedArray" : "Fin")) throw new Error("Wrong collection");
        this.collection = collection.id;
    }
}

export class FinFrom {
    readonly kind: "FinFrom";
    readonly type: TypeId;
    readonly target: CollectionHead;

    constructor(type: TypeId, target: CollectionHead) {
        this.kind = "FinFrom";
        this.type = type;
        this.target = target;
    }
}

export class Construction implements ImplicitlyCopyable {
    readonly kind: "Construct";
    readonly type: TypeId;
    readonly initializer: Initializer | null;

    constructor(type: TypeId, initializer: Initializer | null) {
        this.kind = "Construct";
        this.type = type;
        this.initializer = initializer;
    }
}

export class SlotCall {
    resultCopy: boolean;
    readonly kind: "OperatorCall" | "OperatorUpdate";
    readonly type: TypeId;
    readonly operator: NumericOperator;
    readonly declaration: DeclarationId;
    readonly signature: TypeId;
    readonly actuals: Environment | null;

    constructor(kind: "OperatorCall" | "OperatorUpdate", type: TypeId, slot: SlotOperator,
        declaration: DeclarationId, signature: TypeId, actuals: Environment | null) {
        this.resultCopy = false;
        this.actuals = actuals;
        this.kind = kind;
        this.type = type;
        this.operator = slot.operation;
        this.declaration = declaration;
        this.signature = signature;
    }
}

export class Arithmetic {
    readonly kind: "Arithmetic" | "Compound";
    readonly operator: NumericOperator;
    readonly domain: NumericKind;
    readonly policy: ArithmeticPolicy;
    readonly type: TypeId;

    constructor(kind: "Arithmetic" | "Compound", operator: NumericOperator, domain: NumericKind, type: TypeId, checked: boolean) {
        this.kind = kind;
        this.operator = operator;
        this.domain = domain;
        this.policy = policy(operator, domain, checked);
        this.type = type;
    }
}

export class OverflowAction implements ImplicitlyCopyable {
    readonly kind: "OverflowTarget" | "CheckOverflow";
    readonly scope: CoreId;
    readonly type: TypeId;

    constructor(kind: "OverflowTarget" | "CheckOverflow", scope: CoreDeclaration, type: TypeId) {
        this.kind = kind;
        if (!scope.isOverflowScope()) throw new Error("Expected overflow scope");
        this.scope = scope.id;
        this.type = type;
    }
}

export class NumericAction {
    readonly kind: "Numeric";
    readonly type: TypeId;
    readonly bits: NumericBits;

    constructor(type: TypeId, bits: NumericBits) {
        this.kind = "Numeric";
        this.type = type;
        this.bits = bits;
    }
}

export class ClassQualifier {
    readonly kind: "ClassQualifier";
    readonly type: TypeId;
    readonly declaration: DeclarationId;

    constructor(type: TypeId, declaration: DeclarationId) {
        this.kind = "ClassQualifier";
        this.type = type;
        this.declaration = declaration;
    }
}

export class EvaluationAction {
    readonly kind: Evaluation;
    readonly type: TypeId;

    constructor(kind: Evaluation, type: TypeId) {
        this.kind = kind;
        this.type = type;
    }
}

export class ParameterAccess {
    readonly kind: Access;
    readonly type: TypeId;
    readonly parameter: uint32;
    readonly storage: TypeId;

    constructor(kind: Access, type: TypeId, parameter: uint32, storage: TypeId) {
        this.storage = storage;
        this.kind = kind;
        this.type = type;
        this.parameter = parameter;
    }
}

export class NamedFunction implements ImplicitlyCopyable {
    readonly kind: NamedUse;
    readonly type: TypeId;
    readonly declaration: DeclarationId;
    readonly slot: uint32;
    readonly actuals: Environment | null;

    constructor(kind: NamedUse, type: TypeId, declaration: DeclarationId, slot: uint32, actuals: Environment | null) {
        this.actuals = actuals;
        this.kind = kind;
        this.type = type;
        this.declaration = declaration;
        this.slot = slot;
    }
}

export class PatternTarget implements ImplicitlyCopyable {
    readonly kind: "PatternTarget";
    readonly type: TypeId;
    readonly operation: CoreId;
    readonly pattern: TypeId;

    constructor(signature: TypeId, operation: CoreDeclaration, pattern: TypeId) {
        this.kind = "PatternTarget";
        this.type = signature;
        if (!operation.isPatternOperation()) throw new Error("Invalid PatternOperation identity");
        this.operation = operation.id;
        this.pattern = pattern;
    }
}

export class TypeTest {
    readonly kind: "TypeTest";
    readonly type: TypeId;
    readonly target: PatternTarget;
    readonly partition: Partition;

    constructor(type: TypeId, target: PatternTarget, partition: Partition) {
        this.kind = "TypeTest";
        this.partition = partition;
        this.type = type;
        this.target = target;
    }
}

export class MoveTarget implements ImplicitlyCopyable {
    readonly kind: "MoveTarget";
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(type: TypeId, operation: CoreDeclaration) {
        this.kind = "MoveTarget";
        this.type = type;
        if (!operation.isMoveOperation()) throw new Error("Invalid MoveOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitMove {
    readonly kind: "ExplicitMove";
    readonly type: TypeId;
    readonly target: MoveTarget;
    readonly live: boolean;

    constructor(target: MoveTarget, live: boolean) {
        this.kind = "ExplicitMove";
        this.live = live;
        this.type = target.type;
        this.target = target;
    }
}

export class MoveClosure {
    readonly kind: "MoveClosure";
    readonly type: TypeId;
    readonly target: MoveTarget;

    constructor(target: MoveTarget) {
        this.kind = "MoveClosure";
        this.target = target;
        this.type = target.type;
    }
}

export class CopyTarget implements ImplicitlyCopyable {
    readonly kind: "CopyTarget";
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(signature: TypeId, operation: CoreDeclaration) {
        this.kind = "CopyTarget";
        this.type = signature;
        if (!operation.isCopyOperation()) throw new Error("Invalid CopyOperation identity");
        this.operation = operation.id;
    }
}

export class ExplicitCopy {
    readonly kind: "ExplicitCopy";
    readonly type: TypeId;
    readonly target: CopyTarget;

    constructor(type: TypeId, target: CopyTarget) {
        this.kind = "ExplicitCopy";
        this.type = type;
        this.target = target;
    }
}

export class ConversionTarget implements ImplicitlyCopyable {
    readonly kind: "ConversionTarget";
    readonly type: TypeId;
    readonly scalar: CoreId;
    readonly domain: NumericKind;
    readonly rule: ConversionRule;

    constructor(signature: TypeId, scalar: CoreDeclaration, rule: ConversionRule) {
        this.kind = "ConversionTarget";
        this.rule = rule;
        this.type = signature;
        this.scalar = scalar.id;
        this.domain = scalar.domain();
    }
}

export class Conversion {
    readonly kind: "Convert";
    readonly type: TypeId;
    readonly target: ConversionTarget;
    readonly policy: ArithmeticPolicy;

    constructor(result: TypeId, target: ConversionTarget, checked: boolean) {
        this.kind = "Convert";
        this.type = result;
        this.target = target;
        this.policy = target.rule === "IntegerModulo" ? (checked ? modeChecked : modeWrapping)
            : target.rule === "Preserve" ? modeExact : modeIEEE;
    }
}

export class UnsafeAction implements ImplicitlyCopyable {
    readonly kind: "Unsafe" | "UnsafeTarget";
    readonly type: TypeId;
    readonly operation: CoreId;

    constructor(kind: "Unsafe" | "UnsafeTarget", type: TypeId, operation: CoreDeclaration) {
        this.kind = kind;
        this.type = type;
        if (!operation.isUnsafeOperation()) throw new Error("Invalid UnsafeOperation identity");
        this.operation = operation.id;
    }
}

export class ExternalCall {
    resultCopy: boolean;
    readonly kind: "ExternalCall";
    readonly type: TypeId;
    readonly target: NamedFunction;
    readonly acknowledgement: NodeId | null;

    constructor(type: TypeId, target: NamedFunction, acknowledgement: NodeId | null) {
        this.resultCopy = false;
        this.kind = "ExternalCall";
        this.type = type;
        this.target = target;
        if (target.kind !== "ExternalTarget") throw new Error("Missing external target");
        this.acknowledgement = acknowledgement;
    }
}

export class SourceCall {
    resultCopy: boolean;
    readonly kind: "SourceCall";
    readonly type: TypeId;
    readonly target: NamedFunction;

    constructor(result: TypeId, target: NamedFunction) {
        this.resultCopy = false;
        this.kind = "SourceCall";
        if (target.kind !== "FunctionTarget") throw new Error("Missing source target");
        this.type = result;
        this.target = target;
    }
}

export class ValueCall {
    private exclusive: NodeList | null;
    resultCopy: boolean;
    readonly kind: "ValueCall";
    readonly type: TypeId;
    readonly signature: TypeId;

    constructor(result: TypeId, signature: TypeId) {
        this.exclusive = null;
        this.resultCopy = false;
        this.kind = "ValueCall";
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

export function sourceDeclaration(action: Action): DeclarationId | null {
    if (action.kind === "SourceCall" || action.kind === "MethodCall") return action.target.declaration;
    if (action.kind === "OperatorCall" || action.kind === "OperatorUpdate") return action.declaration;
    if (action.kind === "Construct" && action.initializer !== null) return action.initializer.declaration;
    return null;
}

export function selectedTypeArguments(action: Action): Environment | null {
    if (action.kind === "OperatorCall" || action.kind === "OperatorUpdate"
        || action.kind === "MethodTarget" || action.kind === "MethodName"
        || action.kind === "FunctionTarget" || action.kind === "ExternalTarget") return action.actuals;
    if (action.kind === "SourceCall" || action.kind === "ExternalCall" || action.kind === "MethodCall") return action.target.actuals;
    throw new Error("No named selection");
}

export function selectedSignature(action: Action): TypeId | null {
    if (action.kind === "FinFrom" || action.kind === "MethodCall" || action.kind === "SourceCall"
        || action.kind === "ResourceCall" || action.kind === "ExternalCall" || action.kind === "TypeTest"
        || action.kind === "ExplicitCopy" || action.kind === "Convert") {
        return action.target.type;
    }
    if (action.kind === "Construct") return action.initializer === null ? null : action.initializer.signature;
    if (action.kind === "ResourceBuild" || action.kind === "OperatorCall" || action.kind === "OperatorUpdate"
        || action.kind === "ValueCall") {
        return action.signature;
    }
    return null;
}
