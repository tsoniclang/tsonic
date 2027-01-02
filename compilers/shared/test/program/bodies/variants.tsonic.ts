// Ask the typed reader about union cases. Numeric tags in a compiled test host are build-local.
import {
    type Occurrence,
    StatementRef,
    ExpressionRef,
    Enter,
    Point,
    BindingRef,
} from "../../../src/core/bodies/structure.js";
import {
    type StatementKind,
    Sequence,
    Evaluate,
    Declare,
    Destructure,
    PatternCheck,
    Store,
    Update,
    Split,
    Branch,
    Choose,
    Loop,
    Traversal,
    Protected,
    ReturnValue,
    ThrowValue,
    BreakLoop,
    ContinueLoop,
    CloseBody,
    Offer,
    type Protocol,
    Elements,
    Scalars,
    Cursor,
    Producer,
} from "../../../src/core/bodies/statements.js";
import {
    type ExpressionKind,
    Literal,
    Read,
    Projection,
    TypeTest,
    Cast,
    Scalar,
    Negate,
    Compare,
    Prefix,
    Conditional,
    ShortCircuit,
    Coalesce,
    Construct,
    Fill,
    Interpolate,
    FunctionValue,
    Call,
    Start,
    Wait,
    Field,
    SharedField,
    ArmValue,
    Element,
    ThroughLoan,
    type ConstructionPart,
    Initializer,
    AppendRange,
    FieldGroup,
} from "../../../src/core/bodies/expressions.js";
import { MemoryOrder, type OrderArgument } from "../../../src/types/builtins/orders.js";
import { NumericDomain } from "../../../src/names/declarations/standard.js";
import { type Fault, type CompareSubject } from "../../../src/types/domains/operators.js";
import {
    type InstanceId,
    type BodyId,
    type ExternalId,
    type ModuleConstantId,
    type InstanceKey,
    type ClosureKey,
    type ExternalKey,
} from "../../../src/core/storage/key.js";
import { type ConstantId } from "../../../src/core/storage/constant.js";
import { CallSignature } from "../../../src/core/storage/signature.js";
import { Id } from "../../../src/base/identity/id.js";
import { type TypeId } from "../../../src/types/rows/type-rows.js";
import {
    MachineTarget,
    type MachineOp,
    type ListActionKind,
    Resize,
    Storage,
    Interior,
    Atomic,
    ListAction,
    SliceAction,
    ScalarUnit,
    ErrorAction,
    ReplaceValue,
    type AtomicKind,
    Init,
    Load,
    Store as AtomicStore,
    Exchange,
    CompareExchange,
    FetchAdd,
} from "../../../src/core/operations/machine.js";
import {
    type Form,
    Ordinary,
    Task,
    SequenceBody,
    AsyncSequence,
    ConstructorBody,
    type Domain,
    Host,
    Device,
    Forward,
    type Submissions,
    type Invocation,
    type Target,
    DispatchSlot,
    Callable,
    Executor,
    Environment,
} from "../../../src/program/targets/control/bodies.js";
import {
    type Use,
    type Suspension,
    type ItemDelivery,
    type Access,
    CopyValue,
    MoveValue,
    Lend,
    SelectOnly,
    type Component,
    FieldPath,
    SavedIndex,
    ArmPath,
    Deref,
    type Activation,
    Immediate,
    Deferred,
    Simultaneous,
    type Reason,
    Normal,
    ReturnResult,
    Raise,
    BreakTo,
    ContinueAt,
    Closing,
    type Arrival,
    CatchAt,
    FinalizeAt,
    Finish,
    type Outcome,
    ContinueHere,
    Path,
    Impossible,
    Outcomes,
    type Delivery,
    ValueDelivery,
    ErrorDelivery,
    RequestDelivery,
    ExhaustedDelivery,
    BoundCheck,
    MeasuredLength,
    type BoundPolicy,
    Proven,
    AlwaysCheck,
    TestOnly,
    Location,
    EntryKey,
} from "../../../src/program/targets/control/events.js";
import {
    type Failure,
    PassOn,
    EnterCleanup,
    Handler,
    NoWork,
    OrderedStart,
    StepRef,
    Arrive,
    type Work,
    EndValue,
    EndRange,
    EndOffer,
    ReleaseStorage,
    Install,
    type Step,
    Guarded,
    Action,
    Ordered,
    type GeneralRef,
} from "../../../src/program/targets/control/cleanup.js";
import { is, Error } from "../../../src/platform/core.js";
import { type List } from "../../../src/platform/list.js";

export function variantStatement(row: StatementKind<Use, Suspension, ItemDelivery>): string {
    if (is<Sequence>(row)) {
        return "Sequence";
    }
    if (is<Evaluate<Use>>(row)) {
        return "Evaluate";
    }
    if (is<Declare<Use>>(row)) {
        return "Declare";
    }
    if (is<Destructure<Use>>(row)) {
        return "Destructure";
    }
    if (is<PatternCheck<Use>>(row)) {
        return "PatternCheck";
    }
    if (is<Store<Use>>(row)) {
        return "Store";
    }
    if (is<Update<Use>>(row)) {
        return "Update";
    }
    if (is<Split<Use>>(row)) {
        return "Split";
    }
    if (is<Branch<Use>>(row)) {
        return "Branch";
    }
    if (is<Choose<Use>>(row)) {
        return "Choose";
    }
    if (is<Loop<Use>>(row)) {
        return "Loop";
    }
    if (is<Traversal<Use, Suspension, ItemDelivery>>(row)) {
        return "Traversal";
    }
    if (is<Protected>(row)) {
        return "Protected";
    }
    if (is<ReturnValue<Use>>(row)) {
        return "ReturnValue";
    }
    if (is<ThrowValue<Use>>(row)) {
        return "ThrowValue";
    }
    if (is<BreakLoop>(row)) {
        return "BreakLoop";
    }
    if (is<ContinueLoop>(row)) {
        return "ContinueLoop";
    }
    if (is<CloseBody>(row)) {
        return "CloseBody";
    }
    if (is<Offer<Use, Suspension>>(row)) {
        return "Offer";
    }
    throw new Error("Unknown Statement variant");
}

export function variantExpression(row: ExpressionKind<Use, Invocation, Suspension>): string {
    if (is<Literal>(row)) {
        return "Literal";
    }
    if (is<Read>(row)) {
        return "Read";
    }
    if (is<Projection<Use>>(row)) {
        return "Projection";
    }
    if (is<TypeTest<Use>>(row)) {
        return "TypeTest";
    }
    if (is<Cast<Use>>(row)) {
        return "Cast";
    }
    if (is<Scalar<Use>>(row)) {
        return "Scalar";
    }
    if (is<Negate<Use>>(row)) {
        return "Negate";
    }
    if (is<Compare<Use>>(row)) {
        return "Compare";
    }
    if (is<Prefix<Use>>(row)) {
        return "Prefix";
    }
    if (is<Conditional<Use>>(row)) {
        return "Conditional";
    }
    if (is<ShortCircuit<Use>>(row)) {
        return "ShortCircuit";
    }
    if (is<Coalesce<Use>>(row)) {
        return "Coalesce";
    }
    if (is<Construct<Use>>(row)) {
        return "Construct";
    }
    if (is<Fill>(row)) {
        return "Fill";
    }
    if (is<Interpolate<Use>>(row)) {
        return "Interpolate";
    }
    if (is<FunctionValue<Use>>(row)) {
        return "FunctionValue";
    }
    if (is<Call<Use, Invocation>>(row)) {
        return "Call";
    }
    if (is<Start<Use>>(row)) {
        return "Start";
    }
    if (is<Wait<Use, Suspension>>(row)) {
        return "Wait";
    }
    throw new Error("Unknown Expression variant");
}

export function variantProtocol(row: Protocol<Use>): string {
    if (is<Elements>(row)) {
        return "Elements";
    }
    if (is<Scalars>(row)) {
        return "Scalars";
    }
    if (is<Cursor<Use>>(row)) {
        return "Cursor";
    }
    if (is<Producer>(row)) {
        return "Producer";
    }
    throw new Error("Unknown Protocol variant");
}

export function variantPart(row: Field | SharedField | ArmValue | Element<Use> | ThroughLoan): string {
    if (is<Field>(row)) {
        return "Field";
    }
    if (is<SharedField>(row)) {
        return "SharedField";
    }
    if (is<ArmValue>(row)) {
        return "ArmValue";
    }
    if (is<Element<Use>>(row)) {
        return "Element";
    }
    if (is<ThroughLoan>(row)) {
        return "ThroughLoan";
    }
    throw new Error("Unknown Part variant");
}

export function variantConstruction(row: ConstructionPart<Use>): string {
    if (is<Initializer<Use>>(row)) {
        return "Initializer";
    }
    if (is<AppendRange<Use>>(row)) {
        return "AppendRange";
    }
    if (is<FieldGroup<Use>>(row)) {
        return "FieldGroup";
    }
    throw new Error("Unknown Construction variant");
}

export function variantOccurrence(row: Occurrence): string {
    if (is<StatementRef>(row)) {
        return "StatementRef";
    }
    if (is<ExpressionRef>(row)) {
        return "ExpressionRef";
    }
    throw new Error("Unknown Occurrence variant");
}

export function variantNode(row: StatementRef | ExpressionRef): string {
    return is<ExpressionRef>(row) ? "Expression" : "Statement";
}

export function variantTaskPrefix(row: StatementRef | Point): string {
    return is<StatementRef>(row) ? "StatementRef" : "Point";
}

export function variantForm(row: Form): string {
    if (is<Ordinary>(row)) {
        return "Ordinary";
    }
    if (is<Task>(row)) {
        return "Task";
    }
    if (is<SequenceBody>(row)) {
        return "SequenceBody";
    }
    if (is<AsyncSequence>(row)) {
        return "AsyncSequence";
    }
    if (is<ConstructorBody>(row)) {
        return "ConstructorBody";
    }
    throw new Error("Unknown Form variant");
}

export function variantKernel(row: Forward | Submissions): string {
    if (is<Forward>(row)) {
        return "Forward";
    }
    return "Submissions";
}

export function variantDomain(row: Domain): string {
    if (is<Host>(row)) {
        return "Host";
    }
    if (is<Device>(row)) {
        return "Device";
    }
    throw new Error("Unknown Domain variant");
}

export function variantPurpose(row: Executor | Environment): string {
    if (is<Executor>(row)) {
        return "Executor";
    }
    if (is<Environment>(row)) {
        return "Environment";
    }
    throw new Error("Unknown Purpose variant");
}

export function variantAccess(row: Access): string {
    if (is<CopyValue>(row)) {
        return "CopyValue";
    }
    if (is<MoveValue>(row)) {
        return "MoveValue";
    }
    if (is<Lend>(row)) {
        return "Lend";
    }
    if (is<SelectOnly>(row)) {
        return "SelectOnly";
    }
    throw new Error("Unknown Access variant");
}

export function variantDeliveryAccess(row: Lend | CopyValue | MoveValue): string {
    if (is<Lend>(row)) {
        return "Lend";
    }
    if (is<CopyValue>(row)) {
        return "CopyValue";
    }
    if (is<MoveValue>(row)) {
        return "MoveValue";
    }
    throw new Error("Unknown DeliveryAccess variant");
}

export function variantComponent(row: Component): string {
    if (is<FieldPath>(row)) {
        return "FieldPath";
    }
    if (is<SharedField>(row)) {
        return "SharedField";
    }
    if (is<SavedIndex>(row)) {
        return "SavedIndex";
    }
    if (is<ArmPath>(row)) {
        return "ArmPath";
    }
    if (is<Deref>(row)) {
        return "Deref";
    }
    throw new Error("Unknown Component variant");
}

export function variantActivation(row: Activation): string {
    if (is<Immediate>(row)) {
        return "Immediate";
    }
    if (is<Deferred>(row)) {
        return "Deferred";
    }
    if (is<Simultaneous>(row)) {
        return "Simultaneous";
    }
    throw new Error("Unknown Activation variant");
}

export function variantReason(row: Reason): string {
    if (is<Normal>(row)) {
        return "Normal";
    }
    if (is<ReturnResult>(row)) {
        return "ReturnResult";
    }
    if (is<Raise>(row)) {
        return "Raise";
    }
    if (is<BreakTo>(row)) {
        return "BreakTo";
    }
    if (is<ContinueAt>(row)) {
        return "ContinueAt";
    }
    if (is<Closing>(row)) {
        return "Closing";
    }
    throw new Error("Unknown Reason variant");
}

export function variantAcquisition(row: Enter | Point): string {
    return is<Enter>(row) ? "Enter" : "Point";
}

export function variantArrival(row: Arrival): string {
    if (is<Point>(row)) {
        return "Point";
    }
    if (is<CatchAt>(row)) {
        return "CatchAt";
    }
    if (is<FinalizeAt>(row)) {
        return "FinalizeAt";
    }
    if (is<Finish>(row)) {
        return "Finish";
    }
    throw new Error("Unknown Arrival variant");
}

export function variantOutcome(row: Outcome): string {
    if (is<ContinueHere>(row)) {
        return "ContinueHere";
    }
    if (is<Path>(row)) {
        return "Path";
    }
    if (is<Impossible>(row)) {
        return "Impossible";
    }
    throw new Error("Unknown Outcome variant");
}

export function variantContexts(row: Outcomes | List<Outcomes>): string {
    if (is<Outcomes>(row)) {
        return "Outcomes";
    }
    return "Contexts";
}

export function variantDelivery(row: Delivery): string {
    if (is<ValueDelivery>(row)) {
        return "ValueDelivery";
    }
    if (is<ErrorDelivery>(row)) {
        return "ErrorDelivery";
    }
    if (is<RequestDelivery>(row)) {
        return "RequestDelivery";
    }
    if (is<ExhaustedDelivery>(row)) {
        return "ExhaustedDelivery";
    }
    throw new Error("Unknown Delivery variant");
}

export function variantPolicy(row: BoundPolicy): string {
    if (is<Proven>(row)) {
        return "Proven";
    }
    if (is<AlwaysCheck>(row)) {
        return "AlwaysCheck";
    }
    if (is<TestOnly>(row)) {
        return "TestOnly";
    }
    throw new Error("Unknown Policy variant");
}

export function variantFailure(row: Failure): string {
    if (is<PassOn>(row)) {
        return "PassOn";
    }
    if (is<EnterCleanup>(row)) {
        return "EnterCleanup";
    }
    if (is<Handler>(row)) {
        return "Handler";
    }
    throw new Error("Unknown Failure variant");
}

export function variantStart(row: NoWork | OrderedStart | StepRef): string {
    if (is<NoWork>(row)) {
        return "NoWork";
    }
    if (is<OrderedStart>(row)) {
        return "OrderedStart";
    }
    if (is<StepRef>(row)) {
        return "StepRef";
    }
    throw new Error("Unknown Start variant");
}

export function variantSuccess(row: EntryKey | Arrive): string {
    if (is<EntryKey>(row)) {
        return "EntryKey";
    }
    if (is<Arrive>(row)) {
        return "Arrive";
    }
    throw new Error("Unknown Success variant");
}

export function variantWork(row: Work): string {
    if (is<EndValue>(row)) {
        return "EndValue";
    }
    if (is<EndRange>(row)) {
        return "EndRange";
    }
    if (is<EndOffer>(row)) {
        return "EndOffer";
    }
    if (is<ReleaseStorage>(row)) {
        return "ReleaseStorage";
    }
    if (is<Install>(row)) {
        return "Install";
    }
    throw new Error("Unknown Work variant");
}

export function variantStep(row: Step): string {
    if (is<Guarded>(row)) {
        return "Guarded";
    }
    if (is<Action>(row)) {
        return "Action";
    }
    throw new Error("Unknown Step variant");
}

export function variantRegion(row: Ordered | GeneralRef): string {
    if (is<Ordered>(row)) {
        return "Ordered";
    }
    return "GeneralRef";
}

export function variantTarget(row: Target): string {
    if (is<Id<InstanceKey>>(row)) {
        return "Instance";
    }
    if (is<Id<ClosureKey>>(row)) {
        return "Closure";
    }
    if (is<Id<ExternalKey>>(row)) {
        return "External";
    }
    if (is<MachineTarget>(row)) {
        return "MachineTarget";
    }
    if (is<DispatchSlot>(row)) {
        return "DispatchSlot";
    }
    if (is<Callable>(row)) {
        return "Callable";
    }
    throw new Error("Unknown Target variant");
}

export function variantBody(row: BodyId): string {
    if (is<Id<InstanceKey>>(row)) {
        return "Instance";
    }
    return "Closure";
}

export function variantFunction(row: BodyId | ExternalId): string {
    if (is<Id<InstanceKey>>(row)) {
        return "Instance";
    }
    if (is<Id<ClosureKey>>(row)) {
        return "Closure";
    }
    return "External";
}

export function variantRoot(row: BindingRef | ModuleConstantId): string {
    if (is<BindingRef>(row)) {
        return "BindingRef";
    }
    return "ModuleConstant";
}

export function variantIndex(row: BindingRef | ConstantId): string {
    if (is<BindingRef>(row)) {
        return "BindingRef";
    }
    return "Constant";
}

export function variantLimit(row: Location | ConstantId | MeasuredLength): string {
    if (is<MeasuredLength>(row)) {
        return "MeasuredLength";
    }
    if (is<Location>(row)) {
        return "Location";
    }
    return "Constant";
}

export function variantSignature(row: CallSignature | TypeId): string {
    if (is<CallSignature>(row)) {
        return "CallSignature";
    }
    return "Type";
}

export function variantMachine(row: MachineOp): string {
    if (is<Storage>(row)) {
        return "Storage";
    }
    if (is<Interior>(row)) {
        return "Interior";
    }
    if (is<Atomic>(row)) {
        return "Atomic";
    }
    if (is<ListAction>(row)) {
        return "ListAction";
    }
    if (is<SliceAction>(row)) {
        return "SliceAction";
    }
    if (is<ScalarUnit>(row)) {
        return "ScalarUnit";
    }
    if (is<ErrorAction>(row)) {
        return "ErrorAction";
    }
    if (is<ReplaceValue>(row)) {
        return "ReplaceValue";
    }
    throw new Error("Unknown Machine variant");
}

export function variantOrder(row: OrderArgument): string {
    if (is<MemoryOrder>(row)) {
        return "MemoryOrder";
    }
    return "Type";
}

export function variantListMethod(row: ListActionKind): string {
    if (is<Resize>(row)) {
        return "Resize";
    }
    return "Method";
}

export function variantHook(row: InstanceId | ExternalId): string {
    if (is<Id<InstanceKey>>(row)) {
        return "Instance";
    }
    return "External";
}

export function variantSubject(row: CompareSubject): string {
    if (is<NumericDomain>(row)) {
        return "NumericDomain";
    }
    return "PlainSubject";
}

export function variantCheck(row: Fault | BoundCheck): string {
    if (is<BoundCheck>(row)) {
        return "BoundCheck";
    }
    return "Fault";
}

export function variantAtomic(row: AtomicKind): string {
    if (is<Init>(row)) {
        return "Init";
    }
    if (is<Load>(row)) {
        return "Load";
    }
    if (is<AtomicStore>(row)) {
        return "AtomicStore";
    }
    if (is<Exchange>(row)) {
        return "Exchange";
    }
    if (is<CompareExchange>(row)) {
        return "CompareExchange";
    }
    if (is<FetchAdd>(row)) {
        return "FetchAdd";
    }
    throw new Error("Unknown Atomic variant");
}
