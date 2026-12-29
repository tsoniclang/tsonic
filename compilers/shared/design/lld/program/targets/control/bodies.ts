/** [lld]
 * Owns: The closed body and its four local reads, selected by Selection.body
 * Excludes: Operation ids, a second call graph or target-specific control recovery
 */

import { design } from "../../../design.js";
import type { borrow, ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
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
import type { BodyId, ExternalId } from "../../../core/storage/key.js";
import type { CallSignature } from "../../../core/storage/signature.js";
import type { MachineTarget } from "../../../core/operations/machine.js";
import type { SourceSite } from "../../rows/program.js";
import type { Event, ItemDelivery, Location, Support, Suspension, Use } from "./events.js";
import type { Cleanup } from "./cleanup.js";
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
export class Task implements ImplicitlyCopyable {}

/** [lld] A producer advanced by synchronous requests. */
export class SequenceBody implements ImplicitlyCopyable {}

/** [lld] A producer with waiting requests. */
export class AsyncSequence implements ImplicitlyCopyable {}

/** [lld] Initialize the receiver selected for this constructor. */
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

    constructor(site: SourceSite, name: string | null, owner: TypeId | null, actuals: owned<List<TypeId>>) {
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

    constructor(type: TypeId, mode: PassingMode, origins: ResultBindingId) {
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

/** [lld] Describe the closed calling convention of this instance. */
export class Signature {
    /** [lld] Receiver when the function takes one. */
    readonly receiver: BindingRef | null;
    /** [lld] Formal bindings in argument order. */
    readonly parameters: List<BindingRef>;
    /** [lld] Captured bindings in acquisition order. */
    readonly captures: List<BindingRef>;
    /** [lld] Additional checked ABI inputs. */
    readonly implicit: List<Implicit>;
    /** [lld] Closed output contract. */
    readonly result: Result;
    /** [lld] Whether failure can escape this body. */
    readonly fails: boolean;

    constructor(
        receiver: BindingRef | null,
        parameters: owned<List<BindingRef>>,
        captures: owned<List<BindingRef>>,
        implicit: owned<List<Implicit>>,
        result: Result,
        fails: boolean,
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

    constructor(position: uint32, suppliers: owned<List<BodyId | ExternalId>>) {
        design();
    }
}

/** [lld] A callable obtained by evaluating an expression. */
export class Callable implements ImplicitlyCopyable {
    /** [lld] Unique target when known. */
    readonly known: BodyId | ExternalId | null;
    /** [lld] Whether invoking the value requires exclusive access. */
    readonly exclusive: boolean;

    constructor(known: BodyId | ExternalId | null, exclusive: boolean) {
        design();
    }
}

/** [lld] A selected machine instruction, direct function, dispatch or callable value. */
export type Target = BodyId | ExternalId | MachineTarget | DispatchSlot | Callable;

/** [lld] A selected target with its exact input and failure contract. */
export class Invocation {
    /** [lld] Resolved target of the call including any machine operation. */
    readonly target: Target;
    /** [lld] Domain of the invocation. */
    readonly domain: Domain;
    /** [lld] Existing direct signature or callable type as supplied by the program. */
    readonly signature: CallSignature | TypeId;
    /** [lld] Whether this call may fail locally. */
    readonly fails: boolean;
    /** [lld] Whether the receiver needs an implicit executor. */
    readonly requiresExecutor: boolean;
    /** [lld] Whether this operation has explicit acknowledgement. */
    readonly acknowledged: boolean;

    constructor(
        target: owned<Target>,
        domain: Domain,
        signature: CallSignature | TypeId,
        fails: boolean,
        requiresExecutor: boolean,
        acknowledged: boolean,
    ) {
        design();
    }
}

/** [lld] The selected statement and the events it owns. */
export class Statement {
    /** [lld] Original source or requesting site. */
    readonly site: SourceSite;
    /** [lld] Named statement children with attached uses. */
    readonly kind: StatementKind<Use, Suspension, ItemDelivery>;
    /** [lld] Phases belonging directly to this statement. */
    readonly events: List<Event>;

    constructor(
        site: SourceSite,
        kind: owned<StatementKind<Use, Suspension, ItemDelivery>>,
        events: owned<List<Event>>,
    ) {
        design();
    }
}

/** [lld] One selected evaluation with its result and owned phases. */
export class Expression {
    /** [lld] Original location even after substitution. */
    readonly site: SourceSite;
    /** [lld] Closed result type. */
    readonly type: TypeId;
    /** [lld] Selected place when this expression identifies storage. */
    readonly place: Location | null;
    /** [lld] Expression children and selected call or suspension facts. */
    readonly kind: ExpressionKind<Use, Invocation, Suspension>;
    /** [lld] Phases belonging directly to this occurrence. */
    readonly events: List<Event>;

    constructor(
        site: SourceSite,
        type: TypeId,
        place: owned<Location | null>,
        kind: owned<ExpressionKind<Use, Invocation, Suspension>>,
        events: owned<List<Event>>,
    ) {
        design();
    }
}

/** [lld] State the representation obligations of a binding. The native layout remains a writer decision. */
export class Storage {
    /** [lld] The backing must have a stable address for the checked accesses. */
    readonly addressRequired: boolean;
    /** [lld] Aliases must observe the same mutable cell. Capturing a value alone does not require one. */
    readonly sharedCell: boolean;
    /** [lld] A selected closure captures this binding. */
    readonly captured: boolean;
    /** [lld] A write to the same occupant can follow capture, including on another loop visit. */
    readonly changedAfterCapture: boolean;
    /** [lld] Occupancy differs between incoming paths and cannot be assumed unconditional. */
    readonly conditional: boolean;
    /** [lld] A partially initialized or partially moved owner must retain its individual live parts. */
    readonly partial: boolean;
    /** [lld] Some possible pause carries this binding. Each resumption gives its exact live list. */
    readonly suspended: boolean;
    /** [lld] The binding must survive its creating activation. */
    readonly escapes: boolean;
    /** [lld] Required backing and rights, including through conversions and cleanup. */
    readonly support: List<Support>;

    constructor(
        addressRequired: boolean,
        sharedCell: boolean,
        captured: boolean,
        changedAfterCapture: boolean,
        conditional: boolean,
        partial: boolean,
        suspended: boolean,
        escapes: boolean,
        support: owned<List<Support>>,
    ) {
        design();
    }
}

/** [lld] A named or generated value shared by its uses. */
export class Binding {
    /** [lld] Declaration or requesting site. */
    readonly site: SourceSite;
    /** [lld] Declaring child when one exists. */
    readonly declaration: StatementRef | null;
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

    constructor(
        site: SourceSite,
        declaration: StatementRef | null,
        name: string | null,
        type: TypeId,
        scope: ScopeRef,
        mode: PassingMode,
        mutable: boolean,
        storage: owned<Storage>,
    ) {
        design();
    }
}

/** [lld] Private storage transferred whole into one selected owner after coverage succeeds. */
export class SelectedRows {
    /** [lld] Preserve the closed statement positions and scope of every sequence. */
    readonly statements: List<Statement>;
    /** [lld] Keep one expression per evaluation including repeated projections of the same value. */
    readonly expressions: List<Expression>;
    /** [lld] Bind declarations, generated storage and implicit inputs in their own reference domain. */
    readonly bindings: List<Binding>;
    /** [lld] Keep one unfiltered cleanup with stable entries for every departure in these rows. */
    readonly cleanup: CleanupPlan;

    /** [lld] Take the completed rows without retaining proof tables, builders or selection state. */
    constructor(
        statements: owned<List<Statement>>,
        expressions: owned<List<Expression>>,
        bindings: owned<List<Binding>>,
        cleanup: owned<CleanupPlan>,
    ) {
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

    /** [lld]
     * Take the sealed rows of this owner. All three node reads check the
     * stamp, reference family and position before lending a row. Project
     * cleanup from the same rows without a reference back to the selection.
     */
    constructor(
        owner: BodyStamp,
        id: BodyId,
        domain: Domain,
        definition: owned<Definition>,
        form: Form,
        signature: owned<Signature>,
        root: StatementRef,
        canSuspend: boolean,
        initial: owned<Suspension | null>,
        cost: uint32,
        rows: owned<SelectedRows>,
    ) {
        design();
    }

    /** [lld] Follow a checked statement reference including an empty sequence. */
    statement(id: StatementRef): borrow<Statement, this> {
        design();
    }

    /** [lld] Read a single expression occurrence with its operand uses. */
    expression(id: ExpressionRef): borrow<Expression, this> {
        design();
    }

    /** [lld] Read the binding through its last support, end or resumption. */
    binding(id: BindingRef): borrow<Binding, this> {
        design();
    }

    /** [lld] Project the required native storage while preserving every semantic exit. */
    cleanup(retained: List<BindingRef>): Cleanup {
        design();
    }
}
