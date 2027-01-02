import type { SymbolicLiteral } from "./events.js";
/** [lld]
 * Owns: The closed body and its four local reads, selected by Selection.body
 * Excludes: Operation ids, a second call graph or target-specific control recovery
 */

import type { DeclarationSite } from "./homes.js";
import type { CountedLoop } from "../selection/counting.js";
import type { Suggestion } from "../selection/suggestions.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { design } from "../../../design.js";
import type { borrow, ImplicitlyCopyable, mut, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { ResultBindingId } from "../../../types/rows/origins.js";
import type {
    BindingRef,
    BodyStamp,
    ExpressionRef,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { ExpressionKind } from "../../../core/bodies/expressions.js";
import type { StatementKind } from "../../../core/bodies/statements.js";
import type { OpenOperation } from "../../../types/builtins/open-numbers.js";
import type {
    BodyId,
    ExternalId,
    InstanceId,
    InstanceKey,
    OverloadKey,
    RequirementKey,
} from "../../../core/storage/key.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { MachineTarget } from "../../../core/operations/machine.js";
import type { SourceSite } from "../../rows/program.js";
import type { Event, ItemDelivery, Location, Outcome, Outcomes, Support, Suspension, Use } from "./events.js";
import type { DeviceSupplier } from "../selection/demand.js";
import type { LoanNeeds, StorageNeeds } from "../selection/storage.js";
import type { Cleanup, End, NativeGroup } from "./cleanup.js";
import type { CleanupPlan } from "./projection.js";

/** [lld] Select ordinary host execution. */
export class Host implements ImplicitlyCopyable {}

/** [lld] Select execution inside a reached device body. */
export class Device implements ImplicitlyCopyable {}

/** [lld] Distinguish different executions of the same selected function. */
export type Domain = Host | Device;

/** [lld] A synchronous function entered directly. */
export class Ordinary implements ImplicitlyCopyable {}

/** [lld] A function with an eager start and task completion. */
export class Task implements ImplicitlyCopyable {
    /** [lld]
     * Stop the eager prefix immediately before this statement or event.
     * Everything earlier in evaluation order has run, including prior
     * operands of the same expression and the task supplied to a wait.
     * Include complete statements and choices without a possible wait.
     * A statement boundary precedes even its test. A point is the first
     * possible suspension or a decision guarding a possible suspension.
     * Null if there is no suspension or no single such boundary after
     * all uses of caller loans and borrowed captures. Entry copies keep
     * their own storage. An early return completes the task and a
     * failure in the prefix fails it.
     */
    readonly prefix: StatementRef | Point | null;

    constructor(prefix: StatementRef | Point | null) {
        design();
    }
}

/** [lld] A producer advanced by synchronous requests. */
export class SequenceBody implements ImplicitlyCopyable {}

/** [lld] A producer with waiting requests. */
export class AsyncSequence implements ImplicitlyCopyable {}

/** [lld]
 * Initialize this one receiver. A target needing separate field storage
 * assembles it at Outcomes.completesReceiver. Preserve the same receiver
 * and any existing field addresses. Never infer readiness from field order.
 */
export class ConstructorBody implements ImplicitlyCopyable {
    /** [lld] Storage that becomes the constructed result. */
    readonly receiver: BindingRef;

    constructor(receiver: BindingRef) {
        design();
    }
}

/** [lld] Choose the calling convention independently of return type spelling. */
export type Form = Ordinary | Task | SequenceBody | AsyncSequence | ConstructorBody;

/** [lld] Identify the closed declaration for diagnostics and naming. */
export class Definition {
    /** [lld] Declaration or generation request. */
    readonly site: SourceSite;
    /** [lld] Name if there is a written declaration. */
    readonly name: string | null;
    /** [lld] Closed enclosing type when present. */
    readonly owner: TypeId | null;
    /** [lld] Closed arguments for this instance in declaration order. */
    readonly actuals: List<TypeId>;

    constructor(site: SourceSite, name: owned<string | null>, owner: TypeId | null, actuals: owned<List<TypeId>>) {
        design();
    }
}

/** [lld] Describe the return and any borrowed origins. */
export class Result implements ImplicitlyCopyable {
    /** [lld] Closed result type. */
    readonly type: TypeId;
    /** [lld] How ownership or access passes to the caller. */
    readonly mode: PassingMode;
    /** [lld] Selected relation to the input bindings. */
    readonly origins: ResultBindingId;

    /** [lld]
     * A selected caller can retain the returned loan in a field or closure,
     * directly or through a derived loan. Use the same requirement as
     * Storage.storedLoan across all callers of this body. False for owners.
     */
    readonly storedLoan: boolean;
    /** [lld]
     * A selected caller needs the identity of this returned loan for a
     * borrowed interface delivery. Independent of storedLoan, with the
     * same meaning as Storage.interfaceLoan. False for owners.
     */
    readonly interfaceLoan: boolean;
    /** [lld] Private to shared. Connect this selected loan to its written family. Null for owners. */
    readonly loanNode: uint32 | null;

    constructor(type: TypeId, mode: PassingMode, origins: ResultBindingId, loans: LoanNeeds | null) {
        design();
    }
}

/** [lld] Select the implicit execution input required by the call graph. */
export class Executor implements ImplicitlyCopyable {}

/** [lld] Carry a selected closure environment. */
export class Environment implements ImplicitlyCopyable {}

/** [lld] Associate a required implicit input with its checked binding. */
export class Implicit implements ImplicitlyCopyable {
    /** [lld] Reason the input is present. */
    readonly purpose: Executor | Environment;
    /** [lld] Binding holding this implicit value. */
    readonly binding: BindingRef;

    constructor(purpose: Executor | Environment, binding: BindingRef) {
        design();
    }
}

/** [lld] Result binding and outward failure convention. */
export class ReturnConvention implements ImplicitlyCopyable {
    /** [lld] Supply `Signature.result` at construction. */
    readonly result: Result;
    /** [lld] Supply `Signature.fails` at construction. */
    readonly fails: boolean;
    constructor(result: Result, fails: boolean) {
        design();
    }
}

/** [lld] Initialize a distinct owned binding from its incoming value at body entry. */
export class InputHome implements ImplicitlyCopyable {
    /** [lld] Incoming receiver or formal parameter in this signature. */
    readonly input: BindingRef;
    /** [lld] Binding that owns the value after entry, including across a possible pause. */
    readonly home: BindingRef;

    constructor(input: BindingRef, home: BindingRef) {
        design();
    }
}

/** [lld] Move the incoming bindings and their entry initializations into Signature together. */
export class EntryInputs {
    readonly receiver: BindingRef | null;
    parameters: List<BindingRef>;
    homes: List<InputHome>;

    constructor(receiver: BindingRef | null, parameters: owned<List<BindingRef>>, homes: owned<List<InputHome>>) {
        design();
    }
}

/** [lld] Describe the closed calling convention of this instance. */
export class Signature {
    /** [lld] Receiver when the function takes one. */
    readonly receiver: BindingRef | null;
    /** [lld] Formal bindings in argument order. */
    readonly parameters: List<BindingRef>;
    /** [lld]
     * Initialize each distinct owned home once, in entry order, before
     * execution or initial suspension. Use the selected input convention.
     * Each pair names two bindings of this body. Omit identity mappings.
     * Resumption reads the surviving home and never repeats the transfer.
     */
    readonly homes: List<InputHome>;
    /** [lld] Logical captured bindings, in acquisition order, independent of the native carrier. */
    readonly captures: List<BindingRef>;
    /** [lld]
     * Include exactly one Environment for a closure with a retained hidden
     * environment input. Its binding names the carrier, never an individual
     * capture. Omit it when erased. Executor demand is independent.
     */
    readonly implicit: List<Implicit>;
    /** [lld] Closed output contract. */
    readonly result: Result;
    /** [lld] Whether failure can escape this body. */
    readonly fails: boolean;

    constructor(
        output: ReturnConvention,
        inputs: owned<EntryInputs>,
        captures: owned<List<BindingRef>>,
        implicit: owned<List<Implicit>>,
    ) {
        design();
    }
}

/** [lld] A closed receiver dispatch with its actual suppliers. */
export class DispatchSlot {
    /** [lld] Selected member slot. */
    readonly position: uint32;
    /** [lld] Reached implementations under this selection. */
    readonly suppliers: List<BodyId | ExternalId>;

    /** [lld] Common result of the selected slot and its suppliers. */
    readonly result: Result;

    constructor(position: uint32, suppliers: owned<List<BodyId | ExternalId>>, result: Result) {
        design();
    }
}

/** [lld] A callable obtained by evaluating an expression. */
export class Callable implements ImplicitlyCopyable {
    /** [lld] Unique target when known. */
    readonly known: BodyId | ExternalId | null;
    /** [lld] Whether invoking the value requires exclusive access. */
    readonly exclusive: boolean;

    /** [lld] Common result of the callable type and its suppliers. */
    readonly result: Result;

    constructor(known: BodyId | ExternalId | null, exclusive: boolean, result: Result) {
        design();
    }
}

/** [lld] A selected machine instruction, direct function, dispatch or callable value. */
/** [lld] The checked key of a written call with no single executable callee. */
export class Declared implements ImplicitlyCopyable {
    readonly key: InstanceKey | RequirementKey | OverloadKey;
    constructor(key: InstanceKey | RequirementKey | OverloadKey) {
        design();
    }
}

export type Target = BodyId | ExternalId | MachineTarget | DispatchSlot | Callable | Declared;

/** [lld] Preserve the complete invocation target and every dispatch supplier. */
export function copyTarget(target: Target): Target {
    design();
}

/** [lld] A selected callback and the separate effects of invoking it and ending its environment. */
export class CallbackSupplier implements ImplicitlyCopyable {
    /** [lld] Body number for selection.body in the domain of the selected callback. */
    readonly invocation: uint32;
    /** [lld] Invoking this supplier requires an executor. */
    readonly callExecutor: boolean;
    /** [lld] Ending its owned captures requires an executor, independently of invocation. */
    readonly endExecutor: boolean;

    /** [lld] A retained local owner supplies this action's executor for invocation or cleanup. */
    readonly ownerExecutor: boolean;

    constructor(invocation: uint32, callExecutor: boolean, endExecutor: boolean, ownerExecutor: boolean) {
        design();
    }
}

/** [lld] Effects checked at the call site in this domain. */
export class CallEffects {
    /** [lld] On a receiver-bound launch needing its own executor, consume the job through this entry on the worker. */
    scopedWorker: InstanceId | null;
    /** [lld] Supply `Invocation.fails` at construction. */
    readonly fails: boolean;
    /** [lld] Supply `Invocation.requiresExecutor` at construction. */
    readonly requiresExecutor: boolean;
    /** [lld] Supply `Invocation.acknowledged` at construction. */
    readonly acknowledged: boolean;
    /** [lld] Supply `Invocation.retainsTask` at construction. */
    readonly retainsTask: boolean;
    /** [lld] Transfer each formal's selected callbacks and executor obligations to `Invocation.suppliers`. */
    suppliers: List<List<CallbackSupplier> | null>;

    constructor(
        fails: boolean,
        requiresExecutor: boolean,
        acknowledged: boolean,
        retainsTask: boolean,
        suppliers: owned<List<List<CallbackSupplier> | null>>,
    ) {
        design();
    }
}

/** [lld] A selected target with its exact input and failure contract. */
export class Invocation {
    /** [lld] On a receiver-bound launch needing its own executor, consume the job through this entry on the worker. */
    readonly scopedWorker: InstanceId | null;
    /** [lld] Resolved target of the call including any machine operation. */
    readonly target: Target;
    /** [lld] Domain of the invocation. */
    readonly domain: Domain;
    /** [lld] Dense selected device destination of a direct device call. Absent for host and native operations. */
    readonly device: uint32 | null;
    /** [lld] Existing direct signature or callable type as supplied by the program. */
    readonly signature: CallSignature | TypeId;
    /** [lld] Whether this call may fail locally. */
    readonly fails: boolean;
    /** [lld]
     * Supply the implicit executor to this entry, independently of task
     * retention and readiness. For a function value use the callable
     * type unless the callee is a directCallOnly local closure. Keep
     * that concrete entry even when its home survives a suspension.
     */
    readonly requiresExecutor: boolean;
    /** [lld] Whether this operation has explicit acknowledgement. */
    readonly acknowledged: boolean;
    /** [lld]
     * An owned task result may stay pending independently of its consumer.
     * If true, admit the pending result once unless it already has a root.
     * If false and the consuming operation is a direct wait, await the
     * producer in the waiting chain without admitting a separate task.
     * This includes a call requiring the executor with no proof of immediate
     * completion. A forwarding return or background handoff also needs no
     * separate admission at the call. Its own operation determines delivery.
     * If admission after a successful invocation is refused, finish the
     * refused registration's cleanup once and store the final error as
     * the task's failed result. Continue the caller normally. This is
     * independent of Invocation.fails. A forwarder preserves that result
     * without retrying admission. The observing wait receives ErrorDelivery.
     */
    readonly retainsTask: boolean;
    /** [lld]
     * One set per formal input in Call.inputs order, excluding the separate receiver.
     * At one call an empty set proves no callback can arrive. Null means unresolved.
     * In a grouped body only a non-empty set is evidence. Never infer absence from the representative.
     * Never expose the private supplier source, operation or slot.
     */
    readonly suppliers: List<List<CallbackSupplier> | null>;

    /** [lld]
     * True if any selected supplier of this written input needs the live
     * native owner's executor. Exclude the receiver. A plain input,
     * receiver callback or worker never requests this convention.
     */
    ownerExecutor(input: uint32): boolean {
        design();
    }

    constructor(
        effects: owned<CallEffects>,
        target: owned<Target>,
        domain: Domain,
        signature: CallSignature | TypeId,
        device: uint32 | null,
    ) {
        design();
    }
}

/** [lld] The selected statement and the events it owns. */
export class Statement {
    /** [lld] Optional native range proof. Null on other statements. */
    readonly counted: CountedLoop | null;
    /** [lld] Original source or requesting site. */
    readonly site: SourceSite;
    /** [lld] Named statement children with attached uses. */
    readonly kind: StatementKind<Use, Suspension, ItemDelivery>;
    /** [lld] Phases belonging directly to this statement. */
    readonly events: List<Event>;
    /** [lld] True exactly when some selected context can enter this statement before evaluating any child. */
    readonly reachable: boolean;

    constructor(
        site: SourceSite,
        kind: owned<StatementKind<Use, Suspension, ItemDelivery>>,
        events: owned<List<Event>>,
        reachable: boolean,
        counted: CountedLoop | null,
    ) {
        design();
    }
}

/** [lld] A host helper with the supplier environment selected for this occurrence. */
export class Forward implements ImplicitlyCopyable {
    /** [lld] Read this number in the Host domain, including for a function-valued helper. */
    readonly number: uint32;

    constructor(number: uint32) {
        design();
    }
}

/** [lld] A host invocation that submits one or more kernels. */
export class Submissions {
    /** [lld]
     * Index by formal position in Call.inputs. Each present number indexes
     * Facts.kernels.launches in this selection. Null denotes an ordinary input.
     */
    readonly launches: List<uint32 | null>;

    constructor(launches: owned<List<uint32 | null>>) {
        design();
    }
}

/** [lld]
 * The innermost contributing test and its outcome as written in this body.
 * The selected payload is proved under that test's enclosing path. This
 * fact alone does not prove that a set of native patterns is exhaustive.
 */
export class Narrowing implements ImplicitlyCopyable {
    readonly decision: Point;
    readonly taken: boolean;

    constructor(decision: Point, taken: boolean) {
        design();
    }
}

/** [lld] The source and selected result before attaching executable children. */
/** [lld] A written operation before the operand domain is supplied. Take both operands once in source order. */
export class Calculation {
    readonly left: Use;
    readonly operation: OpenOperation;
    readonly right: Use | null;
    readonly compute: Point;
    constructor(left: owned<Use>, operation: OpenOperation, right: owned<Use | null>, compute: Point) {
        design();
    }
}

export type PublishedExpression = ExpressionKind<Use, Invocation, Suspension> | Calculation | SymbolicLiteral;

/** [lld] Return only a direct application of a named routine. A declared call, a closure or a dispatch is not evidence of a closed target. */
export function instanceTarget(kind: PublishedExpression): InstanceId | null {
    design();
}

export class ExpressionSite {
    /** [lld] Filled before sealing a reachable arm projection. */
    narrowing: Narrowing | null;
    /** [lld] Record the selected copy access of a reachable expression. */
    copied: boolean;
    /** [lld] Supply Expression.site including the original module and range. */
    readonly site: SourceSite;
    /** [lld] Supply Expression.type after closing its arguments. */
    readonly type: TypeId;
    /** [lld] Transfer the evaluated location, if any, to Expression.place. */
    place: Location | null;
    /** [lld] Supply Expression.reachable from selected control at entry. */
    readonly reachable: boolean;

    /** [lld] Preferred spelling of the evaluated operation. */
    readonly preferred: Suggestion;
    constructor(
        site: SourceSite,
        type: TypeId,
        place: owned<Location | null>,
        reachable: boolean,
        preferred: Suggestion,
    ) {
        design();
    }
}

/** [lld] One selected evaluation with its result and owned phases. */
export class Expression {
    /** [lld] Only a selected arm projection can reuse the tested payload. This does not change its access. */
    readonly narrowing: Narrowing | null;
    /** [lld] Whether the selected access copies this result. */
    readonly copied: boolean;
    /** [lld] Authored spellings and generated words in preference order, for a value that needs storage. */
    readonly names: Suggestion;
    /** [lld] Original location even after substitution. */
    readonly site: SourceSite;
    /** [lld] Closed result type. */
    readonly type: TypeId;
    /** [lld] Selected place when this expression identifies storage. */
    readonly place: Location | null;
    /** [lld] Expression children and selected call or suspension facts. */
    readonly kind: PublishedExpression;
    /** [lld] Phases belonging directly to this occurrence. */
    readonly events: List<Event>;
    /** [lld] True exactly when some selected context can enter this evaluation, even if no value ever returns. */
    readonly reachable: boolean;

    /** [lld]
     * Host only. Forward selects a specialized helper at Call or FunctionValue.
     * Submissions belongs to the submitting Call. No answer on an ordinary
     * expression. A direct device call uses Invocation.device instead.
     */
    readonly kernel: Forward | Submissions | null;

    /** [lld] Environment number of this reached device closure build. Null on hosts and all other occurrences. */
    readonly deviceLayout: uint32 | null;

    constructor(
        source: owned<ExpressionSite>,
        kernel: owned<Forward | Submissions | null>,
        deviceLayout: uint32 | null,
        kind: owned<PublishedExpression>,
        events: owned<List<Event>>,
    ) {
        design();
    }
}

/** [lld] Address and mutation facts shared with captures. */
export class Sharing implements ImplicitlyCopyable {
    /** [lld] Supply `Storage.addressRequired` at construction. */
    readonly addressRequired: boolean;
    /** [lld] Aliases must observe the same cell: a closure holds a loan of this binding and a write can follow.
     * Address requirements, input replacement and stored loans are independent.
     */
    readonly sharedCell: boolean;
    /** [lld] Supply `Storage.captured` at construction. */
    readonly captured: boolean;
    /** [lld] Supply the selected mutable input's Storage.replacesInput. */
    readonly replacesInput: boolean;
    /** [lld] Supply the selected binding's Storage.storedLoan. */
    readonly storedLoan: boolean;
    /** [lld] Supply Storage.interfaceLoan from the same selected loan. */
    readonly interfaceLoan: boolean;
    /** [lld] Private to shared. Connect this selected loan to its written family. Null for owners. */
    readonly loanNode: uint32 | null;
    constructor(
        addressRequired: boolean,
        captured: boolean,
        changedAfterCapture: boolean,
        replacesInput: boolean,
        loans: LoanNeeds | null,
    ) {
        design();
    }
}

/** [lld] Independent ways that a home can lack all or part of its value. */
export class Occupancy implements ImplicitlyCopyable {
    /** [lld] Supply `Storage.conditional` at construction. */
    readonly conditional: boolean;
    /** [lld] Supply `Storage.partial` at construction. */
    readonly partial: boolean;
    /** [lld] Supply `Storage.movesOutOfCapture` at construction. */
    readonly movesOutOfCapture: boolean;
    constructor(conditional: boolean, partial: boolean, movesOutOfCapture: boolean) {
        design();
    }
}

/** [lld] Initialization and escape facts across paths and suspensions. */
export class Lifetime implements ImplicitlyCopyable {
    /** [lld] Preserve the three occupancy requirements independently. */
    readonly occupancy: Occupancy;
    /** [lld] Supply `Storage.suspended` at construction. */
    readonly suspended: boolean;
    /** [lld] Supply `Storage.escapes` at construction. */
    readonly escapes: boolean;
    /** [lld] Supply Storage.directCallOnly for the occupant of this binding. */
    readonly directCallOnly: boolean;
    /** [lld] Supply Storage.readOnlyInput for this signature binding. */
    readonly readOnlyInput: boolean;
    constructor(
        occupancy: Occupancy,
        suspended: boolean,
        escapes: boolean,
        directCallOnly: boolean,
        readOnlyInput: boolean,
    ) {
        design();
    }
}

/** [lld] State the representation obligations of a binding. The native layout remains a writer decision. */
export class Storage {
    /** [lld]
     * Require this binding's address when a mutable loan crossing a
     * boundary can replace the whole referent. Include a write on either
     * exit, a later replacement through a returned or retained loan, and
     * a call whose possible effects do not exclude replacement. Carry the
     * requirement along the entire forwarding path. A closed contents-only
     * use establishes no whole replacement.
     *
     * Preserve a mutable input's location at selected entries and indirect
     * suppliers, and at native and indirect calls, even without replacement.
     * Include the whole actual and forwarding inputs. A contents-only slice
     * passes its view. JavaScript uses the original base and key for such a
     * location. C#, Rust and Mojo can supply it directly with ref, &mut and
     * mut respectively. This requirement alone never demands a heap box,
     * a stored pointer or an additional field.
     *
     * Also require the original location for a scalar whose loan is
     * stored in a keyed field or installed as a mutable loan in a
     * local, including the whole actual lent through a temporary or
     * a forwarding input. For a conditional local loan keep the
     * location of either possible source even if the local is never
     * read. A read-only local loan alone imposes no such requirement.
     * A copy of the scalar cannot
     * supply that location. This does not make replacesInput true.
     * Copying a scalar value into an owned field requires no such address.
     * Preserve loan identity, lifetime and backing independently
     * for comparisons, reborrows and retained references. An immediate
     * read, suspension or a loan of a projected element alone does not require
     * the address of the containing binding. Preserve the actual loan and its
     * backing in support, including for an implicitly copied traversal item.
     * Only sharedCell requires aliases to share a mutable cell.
     */
    readonly addressRequired: boolean;
    /** [lld]
     * True exactly when a selected use of this mutable receiver or parameter
     * may replace its whole referent, directly or through a forwarded loan.
     * Include a later replacement through a returned or retained loan.
     * Writing a field or element alone does not replace the input. False for
     * other bindings. Binding.mutable describes permission, not this effect.
     */
    readonly replacesInput: boolean;
    /** [lld]
     * True for a loan binding that supplies a field, closure environment
     * or wait frame, directly or through selected calls, results and
     * projections. Include
     * a saved base when a derived loan is stored. Preserve its identity
     * for the stored lifetime. This implies neither whole replacement
     * nor capture or escape of this binding. False for owning bindings.
     */
    readonly storedLoan: boolean;
    /** [lld]
     * A borrowed interface delivery needs this loan's referent. Preserve
     * the location through the view's use, including an immediate call.
     * In outer<S extends Source<string>>(source: S), passing source to
     * first(source: Source<string>) must preserve the object behind source.
     * This does not mean that a field retains the loan, that this
     * binding escapes or that an input can be replaced. False for owners.
     */
    readonly interfaceLoan: boolean;
    /** [lld] Private to shared. Connect this selected loan to its written family. Null for owners. */
    readonly loanNode: uint32 | null;
    /** [lld] Aliases must observe the same mutable cell. Capturing a value alone does not require one. */
    readonly sharedCell: boolean;
    /** [lld] A selected closure holds a loan of this binding. Taking an owned value into a capture gives it independent storage. */
    readonly captured: boolean;
    /** [lld]
     * Occupancy differs between incoming paths and cannot be assumed unconditional.
     * This includes different whole-owner presence across contexts entering one written finalizer.
     */
    readonly conditional: boolean;
    /** [lld] A partially initialized or partially moved owner must retain its individual live parts. */
    readonly partial: boolean;
    /** [lld]
     * A reached move takes the whole value from this owned capture
     * while its closure environment remains live. The home must allow
     * the interval without an occupant, even if every return restores it.
     * An ordinary replacement, a move of only a field or a transfer
     * into the closure at creation does not establish this fact.
     * False for a once closure that consumes the environment itself.
     */
    readonly movesOutOfCapture: boolean;
    /** [lld] Some possible pause carries this binding. Each resumption gives its exact live list. */
    readonly suspended: boolean;
    /** [lld] The binding must survive its creating activation. */
    readonly escapes: boolean;
    /** [lld]
     * True only for a local closure binding with at least one reachable
     * invocation and every reachable value use as its direct callee.
     * Passing, returning, aliasing, capturing or storing the closure, or
     * observing its identity, disqualifies it. A known target alone does
     * not suffice. Preserve all capture, invocation and end obligations.
     */
    readonly directCallOnly: boolean;
    /** [lld]
     * The selected body only reads this input. No reachable use observes
     * its identity, changes it, moves it, stores it, captures it or passes
     * it out, even through a part or a loan. A temporary may carry a
     * read to a proven read-only formal of a direct synchronous callee.
     * Returning the comparison of a scalar field is allowed. Returning the input is
     * not. False for other bindings and whenever the proof is incomplete.
     *
     * This describes the callee alone. At a direct call of the selected
     * instance a writer may represent CopyValue by the original only
     * when the corresponding formal has this proof and the source is
     * independently stable from observation through the last read.
     * A private constant with no exposed mutable alias qualifies. A
     * later argument or another input may change a local even when this
     * formal only reads it. Neither a null save nor stability through
     * handoff alone proves stability through the call. Preserve all
     * saves, conversions, effects and ends. Never apply this permission
     * to a call through a function value, an interface or a provider.
     */
    readonly readOnlyInput: boolean;
    /** [lld]
     * Required backing and rights, including through conversions and cleanup.
     * A local initialized with a loan carries the alternatives at that
     * installation, independently of subsequent uses.
     */
    readonly support: List<Support>;

    /** [lld]
     * Closed requirements of this whole list. Null for nonlists and whenever
     * a private specialization cannot be justified. Null never grants fixed length.
     */
    readonly list: StorageNeeds | null;
    /** [lld] A projection needs the original backing of this list, fixed array or slice to survive. */
    readonly requiresBacking: boolean;

    constructor(
        sharing: Sharing,
        lifetime: Lifetime,
        support: owned<List<Support>>,
        list: StorageNeeds | null,
        requiresBacking: boolean,
    ) {
        design();
    }
}

/** [lld] A named or generated value shared by its uses. */
export class Binding {
    /** [lld] Permit a read loan at this declaration in place of the implicit initializer copy. */
    readonly declared: TypeId | null;
    readonly lendInitial: boolean;
    /** [lld] Authored spellings and generated words in preference order, for a value that needs storage. */
    readonly names: Suggestion;
    /** [lld] Declaration or requesting site. */
    readonly site: SourceSite;
    /** [lld] Declaring child when one exists. */
    readonly declaration: StatementRef | null;
    readonly temporary: boolean;
    /** [lld] Written name if present. */
    readonly name: string | null;
    /** [lld] Closed storage type. */
    readonly type: TypeId;
    /** [lld] Scope that owns this binding. */
    readonly scope: ScopeRef;
    /** [lld] Selected ownership or access convention. */
    readonly mode: PassingMode;
    /** [lld] Whether the binding permits replacement. */
    readonly mutable: boolean;
    /** [lld] Lifetime, backing and suspension requirements. */
    readonly storage: Storage;
    /** [lld]
     * The fixed supplier of a device input, local or capture. Read its
     * layout in the selected environments before emitting any call.
     * A null invocation still has a layout. Null supplier for a host
     * binding or a slot without a fixed value.
     */
    readonly supplier: DeviceSupplier | null;

    constructor(source: DeclarationSite, type: TypeId, mode: PassingMode, mutable: boolean, storage: owned<Storage>) {
        design();
    }
}

/** [lld] Private columns transferred into one selected owner after coverage succeeds. */
export class SelectedRows {
    /** [lld] Preserve the closed statement positions and scope of every sequence. */
    statements: List<Statement>;
    /** [lld] Keep one expression per evaluation including repeated projections of the same value. */
    expressions: List<Expression>;
    /** [lld] Keep one unfiltered cleanup with stable entries for every departure in these rows. */
    cleanup: CleanupPlan;

    /** [lld] Transfer the ordered home table directly into `SelectedBody.bindings`. */
    bindings: List<Binding>;
    /** [lld] Loss evidence from the selected cleanup before any native projection. */
    readonly taskLoss: TaskLoss | null;

    /** [lld] Move the columns into their single owner after checking their common stamp. */
    constructor(
        statements: owned<List<Statement>>,
        expressions: owned<List<Expression>>,
        cleanup: owned<CleanupPlan>,
        bindings: owned<List<Binding>>,
        taskLoss: TaskLoss | null,
    ) {
        design();
    }
}

/** [lld] One stamped publication of a reached body in its domain. */
export class BodyIdentity implements ImplicitlyCopyable {
    /** [lld] Supply `SelectedBody.owner` at construction. */
    readonly owner: BodyStamp;
    /** [lld] Supply `SelectedBody.id` at construction. */
    readonly id: BodyId;
    /** [lld] Supply `SelectedBody.domain` at construction. */
    readonly domain: Domain;
    /** [lld] Number in the selected execution domain. */
    readonly number: uint32;
    constructor(owner: BodyStamp, id: BodyId, domain: Domain, number: uint32) {
        design();
    }
}

/** [lld] First certain loss of an owned task on an ordinary selected exit. */
export class TaskLoss implements ImplicitlyCopyable {
    /** [lld] Site of the operation that loses the task or its containing value. */
    readonly site: SourceSite;
    /** [lld] The mandatory owning field, or null for a directly owned task. */
    readonly field: string | null;
    /** [lld] Field declaration or unique creation site when known, including across modules. */
    readonly related: SourceSite | null;

    constructor(site: SourceSite, field: owned<string | null>, related: SourceSite | null) {
        design();
    }
}

/** [lld] Entry, initial suspension and verified execution facts. */
export class Execution {
    /** [lld] Supply `SelectedBody.form` at construction. */
    readonly form: Form;
    /** [lld] Supply `SelectedBody.root` at construction. */
    readonly root: StatementRef;
    /** [lld] Supply `SelectedBody.canSuspend` at construction. */
    readonly canSuspend: boolean;
    /** [lld] Supply `SelectedBody.initial` at construction. */
    initial: Suspension | null;
    /** [lld] Supply `SelectedBody.cost` at construction. */
    readonly cost: uint32;
    constructor(form: Form, root: StatementRef, canSuspend: boolean, initial: owned<Suspension | null>, cost: uint32) {
        design();
    }
}

/** [lld] A single closed body in a reached domain, with no verification walker. */
export class SelectedBody {
    /** [lld] Stamp required by all local reads. */
    readonly owner: BodyStamp;
    /** [lld] Reached function or closure. */
    readonly id: BodyId;
    /** [lld] Selected execution domain. */
    readonly domain: Domain;
    /** [lld] Lookup key in this domain. For Device it indexes the exact selected binding and site. */
    readonly number: uint32;
    /** [lld] Declaration and its actual arguments. */
    readonly definition: Definition;
    /** [lld] Entry and suspension convention. */
    readonly form: Form;
    /** [lld] Inputs, captures and result. */
    readonly signature: Signature;
    /** [lld] Sequence at the start of execution. */
    readonly root: StatementRef;
    /** [lld] Some reached suspension has a possible verified pause, independent of immediate completion. */
    readonly canSuspend: boolean;
    /** [lld] First producer request and unopened close, absent for nonproducers. */
    readonly initial: Suspension | null;
    /** [lld] Verified size for an existing native hint. */
    readonly cost: uint32;
    /** [lld] First certain ordinary loss in selected execution order, or null without such evidence. */
    readonly taskLoss: TaskLoss | null;
    /** [lld]
     * All declarations, generated storage and implicit inputs in BindingRef.position order.
     * This is the single table indexed by binding(id). Choose native homes from it before
     * projecting cleanup once, without a preliminary walk over the executable children.
     */
    readonly bindings: List<Binding>;

    /** [lld]
     * Take the sealed rows of this owner. All three node reads check the
     * stamp, reference family and position before lending a row. Project
     * cleanup from the same rows without a reference back to the selection.
     */
    constructor(
        identity: BodyIdentity,
        execution: owned<Execution>,
        definition: owned<Definition>,
        signature: owned<Signature>,
        rows: owned<SelectedRows>,
    ) {
        design();
    }

    /** [lld] Follow a checked statement reference including an empty sequence. */
    statement(id: StatementRef): borrow<Statement, this> {
        design();
    }

    /** [lld] Expose the dense range of expression references under this body's stamp, including calls with open contracts. */
    expressionCount(): uint32 {
        design();
    }

    /** [lld] Return the reference at a valid position with this body's stamp. Reject an index outside the expression range. */
    expressionRef(position: uint32): ExpressionRef {
        design();
    }

    /** [lld] Read a single expression occurrence with its operand uses. */
    expression(id: ExpressionRef): borrow<Expression, this> {
        design();
    }

    /** [lld] Where an event happens in the source. It is the site of the statement or expression that owns it. */
    site(point: Point): SourceSite {
        design();
    }

    /** [lld] Where the value of a use lies, if it lies anywhere. It is the place of its expression. */
    place(use: Use): borrow<Location | null, this> {
        design();
    }

    /** [lld] Read the binding through its last support, end or resumption. */
    binding(id: BindingRef): borrow<Binding, this> {
        design();
    }

    /** [lld] Return the selected ends for the requirements of this body without imposing a retention policy. */
    endingUses(): List<End> {
        design();
    }

    /** [lld] Unfiltered verified cleanup, before a language projects storage.
     * Keep the entries as well as the steps. A region can have several starts.
     * Follow each path from its event and outcome, including failure entries. */
    plan(): borrow<Cleanup, this> {
        design();
    }

    /** [lld] Project native storage by binding and explicit ends of displaced values behind loans by closed type. Preserve every semantic exit. */
    cleanup(retained: List<BindingRef>, through: Uint32Vector | null): Cleanup {
        design();
    }

    /** [lld] Open one writer record with this body's chosen cleanup projection. Reject a foreign owner. */
    emission(cleanup: Cleanup): Emission {
        design();
    }
}

class Signal implements ImplicitlyCopyable {
    readonly bit: uint32;
    readonly name: string;

    constructor(bit: uint32, name: string) {
        this.bit = bit;
        this.name = name;
    }

    /** [lld]
     * Borrow the matching completed, failed, left, yes, no, exhausted
     * or closed answer, including Impossible. An absent answer gives
     * null. Reject the replacement signal since its entry key is not
     * an Outcome. Reading never records handling.
     */
    outcome(row: Outcomes): borrow<Outcome | null, row> {
        design();
    }

    /** [lld] Only the replacement signal selects row.replacement, an entry key. */
    replacing(): boolean {
        design();
    }
}

export type { Signal };
export const signalCompleted = new Signal(1, "completed");
export const signalFailed = new Signal(2, "failed");
export const signalLeft = new Signal(4, "left");
export const signalYes = new Signal(8, "yes");
export const signalNo = new Signal(16, "no");
export const signalExhausted = new Signal(32, "exhausted");
export const signalClosed = new Signal(64, "closed");
export const signalReplacement = new Signal(128, "replacement");

class Disposition implements ImplicitlyCopyable {
    readonly shift: uint32;

    constructor(shift: uint32) {
        this.shift = shift;
    }
}

export type { Disposition };
export const writtenSignal = new Disposition(8);
export const nativeSignal = new Disposition(16);
export const impossibleSignal = new Disposition(24);

/** [lld]
 * One writer's handling of one selected body. Index statement and
 * expression phases in published order. Only events with Event.reachable
 * contribute rows. Keep all eight supplied bits per context, including
 * Impossible, independently of writer visits. Keep dispositions separately.
 *
 * Credit only a sequential completed answer to native order here. A
 * ContinueHere needs no additional action. A Path must follow the checked
 * normal successor to a Point. The verifier already requires the next
 * sibling or the structured successor of the block. Phase numbers do
 * not establish adjacency. Require no fault, payload, protected transfer,
 * waiting resumption or continuation, and Cleanup.first(entry) must be
 * Arrive in this projection. An installation, sample, flag change or other
 * effective work prevents this credit. Keep explicit receiver and item
 * delivery duties. Never credit Impossible, either test answer, a failure,
 * a jump, exhaustion, close or replacement. Even a break with an empty
 * cleanup needs handling at the emitting construct. Writers must not
 * sweep over the remaining events to mark them as native.
 *
 * Each remaining obligation must be reachable by a named point on the
 * selected operation or one of its uses, including the initial suspension.
 * The shared coverage test handles only points obtained from these roles
 * and requires a complete record in each projection. An event's own point,
 * a transfer destination and the order of phases cannot supply a role.
 *
 * Preserve explicit handling of supplied completions and all validation.
 * No mutation of the body, cleanup projection or generated program.
 */
export class Emission {
    constructor(owner: BodyStamp, number: uint32, rows: SelectedRows, cleanup: Cleanup) {
        design();
    }

    /** [lld]
     * Record just this signal at the operation that emits its work,
     * delegates its effect to native control, or checks impossibility.
     * Accept a single checked index or exactly the indices of this
     * event's native group. Reject an unreachable event, a foreign
     * owner or point, an invalid row, an absent signal or a wrong
     * disposition for Impossible. Several emitted paths can handle
     * the same signal. No other signal is
     * covered by this operation, including at the same point.
     */
    handle(this: mut<Emission>, event: Event, row: uint32 | NativeGroup, signal: Signal, how: Disposition): void {
        design();
    }

    /** [lld]
     * At emission of the native labels of one Choose arm, require this
     * body's cleanup, statement and zero-based arm index, nonempty
     * constants in one-to-one correspondence with the keys, and that
     * arm's labelPoints. For every reachable event in those points and
     * every context, record completed, yes and no when present. Record
     * Impossible as such and native control for the other outcomes.
     * Require local control with no fault and no effective cleanup entry.
     * Reject a check, failure, replacement or any other effect. A guard
     * remains a separate test. Do not cover the subject or destination.
     */
    labels(this: mut<Emission>, body: SelectedBody, cleanup: Cleanup, id: StatementRef, index: uint32): void {
        design();
    }

    /** [lld]
     * Before accepting the body, reject any unhandled signal. Identify
     * the body, occurrence kind and position, phase, row and signal.
     */
    check(): void {
        design();
    }
}
