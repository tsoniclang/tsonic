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
import type { Event, Interval, Location, Support, Suspension, Use } from "./events.js";
import type { Cleanup } from "./cleanup.js";
import type { SelectedRows } from "./publication.js";

export class Host implements ImplicitlyCopyable {}

export class Device implements ImplicitlyCopyable {}

export type Domain = Host | Device;

export class Ordinary implements ImplicitlyCopyable {}

export class Task implements ImplicitlyCopyable {}

export class SequenceBody implements ImplicitlyCopyable {}

export class AsyncSequence implements ImplicitlyCopyable {}

export class ConstructorBody implements ImplicitlyCopyable {
    readonly receiver: BindingRef;

    constructor(receiver: BindingRef) {
        design();
    }
}

export type Form = Ordinary | Task | SequenceBody | AsyncSequence | ConstructorBody;

export class Definition {
    readonly site: SourceSite;
    readonly name: string | null;
    readonly owner: TypeId | null;
    readonly actuals: List<TypeId>;

    constructor(site: SourceSite, name: string | null, owner: TypeId | null, actuals: owned<List<TypeId>>) {
        design();
    }
}

export class Result implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly origins: ResultBindingId;

    constructor(type: TypeId, mode: PassingMode, origins: ResultBindingId) {
        design();
    }
}

export class Executor implements ImplicitlyCopyable {}

export class Environment implements ImplicitlyCopyable {}

export class Implicit implements ImplicitlyCopyable {
    readonly purpose: Executor | Environment;
    readonly binding: BindingRef;

    constructor(purpose: Executor | Environment, binding: BindingRef) {
        design();
    }
}

export class Signature {
    readonly receiver: BindingRef | null;
    readonly parameters: List<BindingRef>;
    readonly captures: List<BindingRef>;
    readonly implicit: List<Implicit>;
    readonly result: Result;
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

export class DispatchSlot {
    readonly position: uint32;
    readonly suppliers: List<BodyId | ExternalId>;

    constructor(position: uint32, suppliers: owned<List<BodyId | ExternalId>>) {
        design();
    }
}

export class Callable implements ImplicitlyCopyable {
    readonly known: BodyId | ExternalId | null;
    readonly exclusive: boolean;

    constructor(known: BodyId | ExternalId | null, exclusive: boolean) {
        design();
    }
}

export type Target = BodyId | ExternalId | MachineTarget | DispatchSlot | Callable;

export class Invocation {
    readonly target: Target;
    readonly domain: Domain;
    readonly signature: CallSignature | TypeId;
    readonly fails: boolean;
    readonly requiresExecutor: boolean;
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

export class Statement {
    readonly site: SourceSite;
    readonly kind: StatementKind<Use, Suspension>;
    readonly events: List<Event>;

    constructor(site: SourceSite, kind: owned<StatementKind<Use, Suspension>>, events: owned<List<Event>>) {
        design();
    }
}

export class Expression {
    readonly site: SourceSite;
    readonly type: TypeId;
    readonly place: Location | null;
    readonly kind: ExpressionKind<Use, Invocation, Suspension>;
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

export class Storage {
    readonly interval: Interval;
    readonly support: List<Support>;
    readonly stable: boolean;
    readonly escapes: boolean;
    readonly across: List<Point>;

    constructor(
        interval: owned<Interval>,
        support: owned<List<Support>>,
        stable: boolean,
        escapes: boolean,
        across: owned<List<Point>>,
    ) {
        design();
    }
}

export class Binding {
    readonly site: SourceSite;
    readonly declaration: StatementRef | null;
    readonly name: string | null;
    readonly type: TypeId;
    readonly scope: ScopeRef;
    readonly mode: PassingMode;
    readonly mutable: boolean;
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

// All lookups require the owner stamped by this selection. The root is a
// Sequence. Only producers have an unopened close departure.

export class SelectedBody {
    readonly owner: BodyStamp;
    readonly id: BodyId;
    readonly domain: Domain;
    readonly definition: Definition;
    readonly form: Form;
    readonly signature: Signature;
    readonly root: StatementRef;
    readonly initial: Suspension | null;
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
        initial: owned<Suspension | null>,
        cost: uint32,
        rows: owned<SelectedRows>,
    ) {
        design();
    }

    // Follow one statement reference, including an empty sequence.
    statement(id: StatementRef): borrow<Statement, this> {
        design();
    }

    // Read one occurrence. Its operands each have their own use.
    expression(id: ExpressionRef): borrow<Expression, this> {
        design();
    }

    // Retain a required owner through support, cleanup and resumption.
    binding(id: BindingRef): borrow<Binding, this> {
        design();
    }

    // Retained contains storage that still needs explicit physical work.
    // All semantic duties, destinations and independent changes survive.
    cleanup(retained: List<BindingRef>): Cleanup {
        design();
    }
}
