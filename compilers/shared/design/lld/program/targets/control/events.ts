/** [lld]
 * Owns: Selected observations, access intervals and transfers at a typed occurrence
 * Excludes: Instruction identities, native storage and cleanup projection
 */

import { design } from "../../../design.js";
import type { ImplicitlyCopyable, owned, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { PassingMode, TypeId } from "../../../types/rows/type-rows.js";
import type { Fault } from "../../../types/domains/operators.js";
import type {
    BindingRef,
    BodyStamp,
    ExpressionRef,
    Phase,
    Point,
    ScopeRef,
    StatementRef,
} from "../../../core/bodies/structure.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { ModuleConstantId } from "../../../core/storage/key.js";
import type { SourceSite } from "../../rows/program.js";

/** [lld] A fixed step in a selected storage path. */
export class FieldPath implements ImplicitlyCopyable {
    /** [lld] Position within the containing layout. */
    readonly index: uint32;
    /** [lld] Result type of this step. */
    readonly type: TypeId;

    constructor(index: uint32, type: TypeId) {
        design();
    }
}

/** [lld] Preserve the original element selection across later effects. */
export class SavedIndex implements ImplicitlyCopyable {
    /** [lld] Evaluated selector binding or constant. */
    readonly index: BindingRef | ConstantId;
    /** [lld] Selected element type. */
    readonly type: TypeId;
    /** [lld] Fixed bound where supplied. */
    readonly bound: uint32 | null;

    constructor(index: BindingRef | ConstantId, type: TypeId, bound: uint32 | null) {
        design();
    }
}

/** [lld] Map one alternative of a shared field to its layout. */
export class Member implements ImplicitlyCopyable {
    /** [lld] Closed member of the union. */
    readonly type: TypeId;
    /** [lld] Field position, absent for a member without physical storage. */
    readonly field: uint32 | null;

    constructor(type: TypeId, field: uint32 | null) {
        design();
    }
}

/** [lld] Project the same field from different closed alternatives. */
export class SharedField {
    /** [lld] Common field spelling. */
    readonly name: string;
    /** [lld] Selected projection type. */
    readonly type: TypeId;
    /** [lld] Layout position for each closed member. */
    readonly members: List<Member>;

    constructor(name: string, type: TypeId, members: owned<List<Member>>) {
        design();
    }
}

/** [lld] Narrow storage to a checked arm. */
export class ArmPath implements ImplicitlyCopyable {
    /** [lld] Closed payload type. */
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

/** [lld] Follow an indirection without evaluating its base again. */
export class Deref implements ImplicitlyCopyable {
    /** [lld] Referent type. */
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

/** [lld] One projection on a stored path. */
export type Component = FieldPath | SharedField | SavedIndex | ArmPath | Deref;

/** [lld] Name a checked place independently of target storage. */
export class Location {
    /** [lld] Binding or module constant holding the base. */
    readonly root: BindingRef | ModuleConstantId;
    /** [lld] Projections in selection order. */
    readonly path: List<Component>;

    constructor(root: BindingRef | ModuleConstantId, path: owned<List<Component>>) {
        design();
    }
}

/** [lld] Bound the use on every relevant path. */
export class Interval {
    /** [lld] First point requiring the value. */
    readonly begin: Point;
    /** [lld] Last supported points including divergent exits. */
    readonly through: List<Point>;

    constructor(begin: Point, through: owned<List<Point>>) {
        design();
    }
}

/** [lld] Evidence keeping a loan or conversion valid. */
export class Support {
    /** [lld] Original checked backing place. */
    readonly backing: Location;
    /** [lld] Permitted access to that backing. */
    readonly rights: PassingMode;
    /** [lld] Lifetime required by dependent uses. */
    readonly interval: Interval;
    /** [lld] Whether the checked selector and backing can recreate the loan. */
    readonly reborrow: boolean;

    constructor(backing: owned<Location>, rights: PassingMode, interval: owned<Interval>, reborrow: boolean) {
        design();
    }
}

/** [lld] Make the selected copy and retain original ownership. */
export class CopyValue implements ImplicitlyCopyable {}

/** [lld] Transfer the value and discharge the prior owner's duty. */
export class MoveValue implements ImplicitlyCopyable {}

/** [lld] Pass a checked right without transferring the owner. */
export class Lend implements ImplicitlyCopyable {}

/** [lld] Keep the place without fetching its contents. */
export class SelectOnly implements ImplicitlyCopyable {}

/** [lld] Specify what the parent does with the evaluated input. */
export type Access = CopyValue | MoveValue | Lend | SelectOnly;

/** [lld] Preserve one input observation through its final handoff. */
export class Use {
    /** [lld] Child occurrence at this operand position. */
    readonly expression: ExpressionRef;
    /** [lld] Checked action on the input. */
    readonly access: Access;
    /** [lld] Read, write or value convention. */
    readonly mode: PassingMode;
    /** [lld] Original selected place if this use has one. */
    readonly place: Location | null;
    /** [lld] When the value must be observed. */
    readonly observe: Point;
    /** [lld] Required temporary for an observation that cannot move. */
    readonly save: BindingRef | null;
    /** [lld] Saved nonconstant selectors in evaluation order. */
    readonly selectors: List<BindingRef>;
    /** [lld] Backing and conversions needed by the use. */
    readonly support: List<Support>;
    /** [lld] When a deferred right becomes active. */
    readonly activate: Point | null;
    /** [lld] Required extent through all dependent paths. */
    readonly interval: Interval;
    /** [lld] Point transferring responsibility to the parent. */
    readonly handoff: Point;
    /** [lld] Test owned by this input when used to choose a child. */
    readonly decision: Point | null;

    constructor(
        expression: ExpressionRef,
        access: Access,
        mode: PassingMode,
        place: owned<Location | null>,
        observe: Point,
        save: BindingRef | null,
        selectors: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        activate: Point | null,
        interval: owned<Interval>,
        handoff: Point,
        decision: Point | null,
    ) {
        design();
    }
}

/** [lld] Carry an ordinary fallthrough. */
export class Normal implements ImplicitlyCopyable {}

/** [lld] Preserve a return across intervening cleanup. */
export class ReturnResult implements ImplicitlyCopyable {}

/** [lld] Carry a failure through its checked handlers. */
export class Raise implements ImplicitlyCopyable {}

/** [lld] Preserve a pending loop exit. */
export class BreakTo implements ImplicitlyCopyable {
    /** [lld] Resolved loop whose exit receives the transfer. */
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

/** [lld] Preserve a pending loop continuation. */
export class ContinueAt implements ImplicitlyCopyable {
    /** [lld] Resolved loop whose next step receives the transfer. */
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

/** [lld] Carry the close of a suspended activation. */
export class Closing implements ImplicitlyCopyable {}

/** [lld] Identify the transfer pending while cleanup executes. */
export type Reason = Normal | ReturnResult | Raise | BreakTo | ContinueAt | Closing;

/** [lld] Retain the transfer and any displaced value. */
export class Pending implements ImplicitlyCopyable {
    /** [lld] Intended transfer before subsequent effects. */
    readonly reason: Reason;
    /** [lld] Held result or error when the transfer carries one. */
    readonly payload: BindingRef | null;
    /** [lld] Ownership of the held value. */
    readonly mode: PassingMode;

    constructor(reason: Reason, payload: BindingRef | null, mode: PassingMode) {
        design();
    }
}

/** [lld] Enter the selected error handler. */
export class CatchAt implements ImplicitlyCopyable {
    /** [lld] Catch body. */
    readonly handler: StatementRef;
    /** [lld] Optional binding for the arriving failure. */
    readonly error: BindingRef | null;

    constructor(handler: StatementRef, error: BindingRef | null) {
        design();
    }
}

/** [lld] Enter the finalizer with the current pending transfer. */
export class FinalizeAt implements ImplicitlyCopyable {
    /** [lld] Finalizer statement to execute. */
    readonly body: StatementRef;

    constructor(body: StatementRef) {
        design();
    }
}

/** [lld] Deliver the surviving result at the body boundary. */
export class Finish implements ImplicitlyCopyable {}

/** [lld] Identify the next semantic destination after work. */
export type Arrival = Point | CatchAt | FinalizeAt | Finish;

/** [lld] One protected transfer saved while its finalizer runs. */
export class Waiting {
    /** [lld] Protecting statement's entry point. */
    readonly protect: Point;
    /** [lld] Saved reason and any held payload. */
    readonly pending: Pending;
    /** [lld] Ordered continuation of this protected transfer. */
    readonly resume: List<Arrival>;
    /** [lld] Enclosing closes when this transfer was saved. */
    readonly closing: List<Point>;

    constructor(protect: Point, pending: Pending, resume: owned<List<Arrival>>, closing: owned<List<Point>>) {
        design();
    }
}

/** [lld] Distinguish activations sharing a site but resuming different transfers. */
export class Context {
    /** [lld] Suspended protected transfers, innermost first. */
    readonly waiting: List<Waiting>;
    /** [lld] Active closing points, innermost first. */
    readonly closing: List<Point>;

    constructor(waiting: owned<List<Waiting>>, closing: owned<List<Point>>) {
        design();
    }
}

/** [lld] A tracked condition of ownership or construction order. */
export class Guard implements ImplicitlyCopyable {
    /** [lld] Region owning the flag. */
    readonly scope: ScopeRef;
    /** [lld] Index in the region's initial flag list. */
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        design();
    }
}

/** [lld] One conditionally applied flag write. */
export class Change implements ImplicitlyCopyable {
    /** [lld] Flag receiving this write. */
    readonly guard: Guard;
    /** [lld] Value assigned when the write runs. */
    readonly value: boolean;
    /** [lld] Skip just this write if the sampled flag is true. */
    readonly unless: Guard | null;

    constructor(guard: Guard, value: boolean, unless: Guard | null) {
        design();
    }
}

/** [lld] Relate a departure to the same entry under any physical projection. */
export class EntryKey implements ImplicitlyCopyable {
    /** [lld] Stamp of the selected body. */
    readonly owner: BodyStamp;
    /** [lld] Index in the complete entry table. */
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

/** [lld] Preserve an exit even when it crosses no physical work. */
export class Departure {
    /** [lld] Initial projected cleanup entry. */
    readonly entry: EntryKey;
    /** [lld] Waiting and closing state at transfer. */
    readonly context: Context;
    /** [lld] Transfer retained through intervening work. */
    readonly pending: Pending;
    /** [lld] Scopes left in execution order. */
    readonly crossed: List<ScopeRef>;
    /** [lld] Changes belonging to this departure alone. */
    readonly changes: List<Change>;
    /** [lld] First destination after cleanup. */
    readonly arrival: Arrival;
    /** [lld] Later destinations through intervening protected regions. */
    readonly continuation: List<Arrival>;

    constructor(
        entry: EntryKey,
        context: owned<Context>,
        pending: Pending,
        crossed: owned<List<ScopeRef>>,
        changes: owned<List<Change>>,
        arrival: Arrival,
        continuation: owned<List<Arrival>>,
    ) {
        design();
    }
}

/** [lld] Record that this particular exit cannot be taken. */
export class Impossible implements ImplicitlyCopyable {}

/** [lld] Follow a verified departure with its failure location. */
export class Path {
    /** [lld] Transfer to take at this point. */
    readonly transfer: Departure;
    /** [lld] Original failure site when the path carries a fault. */
    readonly fault: SourceSite | null;

    constructor(transfer: owned<Departure>, fault: SourceSite | null) {
        design();
    }
}

/** [lld] Advance locally without crossing cleanup. */
export class ContinueHere implements ImplicitlyCopyable {
    /** [lld] Next semantic point within the construct. */
    readonly next: Point;

    constructor(next: Point) {
        design();
    }
}

/** [lld] Distinguish a local continuation, a transfer and a proved impossible exit. */
export type Outcome = ContinueHere | Path | Impossible;

/** [lld] Normal operation completion, including frame value or request delivery. */
export class Completed implements ImplicitlyCopyable {}

/** [lld] Failure raised by the operation or delivered to the wait. */
export class Failed implements ImplicitlyCopyable {}

/** [lld] A written or generated nonlocal transfer. */
export class Left implements ImplicitlyCopyable {}

/** [lld] True edge of the selected predicate. */
export class Yes implements ImplicitlyCopyable {}

/** [lld] False edge of the selected predicate. */
export class No implements ImplicitlyCopyable {}

/** [lld] End of the traversed source. */
export class Exhausted implements ImplicitlyCopyable {}

/** [lld] Close edge of the suspended or unopened activation. */
export class Closed implements ImplicitlyCopyable {}

/** [lld] Name the checked way out of a semantic point. */
export type Signal = Completed | Failed | Left | Yes | No | Exhausted | Closed;

/** [lld] Pair one applicable signal with its exact outcome. */
export class Exit {
    /** [lld] Unique signal within this context. */
    readonly signal: Signal;
    /** [lld] Continuation or proof of impossibility. */
    readonly outcome: Outcome;

    constructor(signal: Signal, outcome: owned<Outcome>) {
        design();
    }
}

/** [lld] Bind every exit to one waiting and closing context. */
export class Outcomes {
    /** [lld] Exact enclosing transfers on entry. */
    readonly context: Context;
    /** [lld] All applicable signals, each represented once. */
    readonly exits: List<Exit>;

    constructor(context: owned<Context>, exits: owned<List<Exit>>) {
        design();
    }
}

/** [lld] An owned phase with its effects and exits. */
export class Event {
    /** [lld] Kind of work performed here. */
    readonly phase: Phase;
    /** [lld] Location preserved for diagnostics and emitted failures. */
    readonly site: SourceSite;
    /** [lld] Whether control can reach this phase. */
    readonly reachable: boolean;
    /** [lld] Required runtime check when present. */
    readonly check: Fault | null;
    /** [lld] Changes performed on completion of the phase. */
    readonly changes: List<Change>;
    /** [lld] Exits grouped by the active context. */
    readonly outcomes: List<Outcomes>;

    constructor(
        phase: Phase,
        site: SourceSite,
        reachable: boolean,
        check: Fault | null,
        changes: owned<List<Change>>,
        outcomes: owned<List<Outcomes>>,
    ) {
        design();
    }
}

/** [lld] Resume a wait or traversal with the delivered value on Completed. */
export class ValueDelivery implements ImplicitlyCopyable {}
/** [lld] Resume a wait or traversal on Failed. */
export class ErrorDelivery implements ImplicitlyCopyable {}
/** [lld] Enter or resume a producer on Completed for the next request. */
export class RequestDelivery implements ImplicitlyCopyable {}
/** [lld] Resume a traversal on Exhausted without installing an item. */
export class ExhaustedDelivery implements ImplicitlyCopyable {}

/** [lld] A frame signal that selects an existing checked exit. */
export type Delivery = ValueDelivery | ErrorDelivery | RequestDelivery | ExhaustedDelivery;

/** [lld] Preserve one case across the pause and use it for every delivery and close. */
export class Resumption {
    /** [lld] Index in the suspension event's Outcomes rows. */
    readonly context: uint32;
    /** [lld] Task or request still owned by this activation. */
    readonly outstanding: BindingRef | null;
    /** [lld] Yielded value held until acceptance. */
    readonly offer: BindingRef | null;
    /** [lld] Bindings surviving this pause. */
    readonly live: List<BindingRef>;
    /** [lld] Required loans and saved selectors. */
    readonly support: List<Support>;
    /** [lld] Applicable frame signals in this context. */
    readonly deliveries: List<Delivery>;

    constructor(
        context: uint32,
        outstanding: BindingRef | null,
        offer: BindingRef | null,
        live: owned<List<BindingRef>>,
        support: owned<List<Support>>,
        deliveries: owned<List<Delivery>>,
    ) {
        design();
    }
}

/** [lld] A wait, offer or request with distinct timing and delivery paths. */
export class Suspension {
    /** [lld] Event owning the applicable outcomes, including Closed. */
    readonly point: Point;
    /** [lld] Whether immediate completion must still take a scheduling turn. */
    readonly turnRequired: boolean;
    /** [lld] Whether this pause permits a cancellation opportunity. */
    readonly cancellable: boolean;
    /** [lld] Position reached on immediate readiness. */
    readonly ready: Point;
    /** [lld] Position that preserves the suspended state. */
    readonly pending: Point;
    /** [lld] Point after resumption without replay of the prefix. */
    readonly resume: Point;
    /** [lld] One frame case per applicable waiting and closing context. */
    readonly cases: List<Resumption>;

    constructor(
        point: Point,
        turnRequired: boolean,
        cancellable: boolean,
        ready: Point,
        pending: Point,
        resume: Point,
        cases: owned<List<Resumption>>,
    ) {
        design();
    }
}
