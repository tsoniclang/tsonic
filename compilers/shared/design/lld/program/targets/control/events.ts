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

export class FieldPath implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly type: TypeId;

    constructor(index: uint32, type: TypeId) {
        design();
    }
}

export class SavedIndex implements ImplicitlyCopyable {
    readonly index: BindingRef | ConstantId;
    readonly type: TypeId;
    readonly bound: uint32 | null;

    constructor(index: BindingRef | ConstantId, type: TypeId, bound: uint32 | null) {
        design();
    }
}

export class Member implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly field: uint32 | null;

    constructor(type: TypeId, field: uint32 | null) {
        design();
    }
}

export class SharedField {
    readonly name: string;
    readonly type: TypeId;
    readonly members: List<Member>;

    constructor(name: string, type: TypeId, members: owned<List<Member>>) {
        design();
    }
}

export class ArmPath implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class Deref implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export type Component = FieldPath | SharedField | SavedIndex | ArmPath | Deref;

export class Location {
    readonly root: BindingRef | ModuleConstantId;
    readonly path: List<Component>;

    constructor(root: BindingRef | ModuleConstantId, path: owned<List<Component>>) {
        design();
    }
}

export class Interval {
    readonly begin: Point;
    readonly through: List<Point>;

    constructor(begin: Point, through: owned<List<Point>>) {
        design();
    }
}

export class Support {
    readonly backing: Location;
    readonly rights: PassingMode;
    readonly interval: Interval;
    readonly reborrow: boolean;

    constructor(backing: owned<Location>, rights: PassingMode, interval: owned<Interval>, reborrow: boolean) {
        design();
    }
}

export class CopyValue implements ImplicitlyCopyable {}

export class MoveValue implements ImplicitlyCopyable {}

export class Lend implements ImplicitlyCopyable {}

export class SelectOnly implements ImplicitlyCopyable {}

export type Access = CopyValue | MoveValue | Lend | SelectOnly;

// Role and index are the position in the named parent field. Conversions
// are explicit child expressions with their own observations and support.

export class Use {
    readonly expression: ExpressionRef;
    readonly access: Access;
    readonly mode: PassingMode;
    readonly place: Location | null;
    readonly observe: Point;
    readonly save: BindingRef | null;
    readonly selectors: List<BindingRef>;
    readonly support: List<Support>;
    readonly activate: Point | null;
    readonly interval: Interval;
    readonly handoff: Point;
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

export class Normal implements ImplicitlyCopyable {}

export class ReturnResult implements ImplicitlyCopyable {}

export class Raise implements ImplicitlyCopyable {}

export class BreakTo implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

export class ContinueAt implements ImplicitlyCopyable {
    readonly loop: StatementRef;

    constructor(loop: StatementRef) {
        design();
    }
}

export class Closing implements ImplicitlyCopyable {}

export type Reason = Normal | ReturnResult | Raise | BreakTo | ContinueAt | Closing;

export class Pending implements ImplicitlyCopyable {
    readonly reason: Reason;
    readonly payload: BindingRef | null;
    readonly mode: PassingMode;

    constructor(reason: Reason, payload: BindingRef | null, mode: PassingMode) {
        design();
    }
}

export class CatchAt implements ImplicitlyCopyable {
    readonly handler: StatementRef;
    readonly error: BindingRef | null;

    constructor(handler: StatementRef, error: BindingRef | null) {
        design();
    }
}

export class FinalizeAt implements ImplicitlyCopyable {
    readonly body: StatementRef;

    constructor(body: StatementRef) {
        design();
    }
}

export class Finish implements ImplicitlyCopyable {}

export type Arrival = Point | CatchAt | FinalizeAt | Finish;

export class Waiting {
    readonly protect: Point;
    readonly pending: Pending;
    readonly resume: List<Arrival>;
    readonly closing: List<Point>;

    constructor(protect: Point, pending: Pending, resume: owned<List<Arrival>>, closing: owned<List<Point>>) {
        design();
    }
}

export class Context {
    readonly waiting: List<Waiting>;
    readonly closing: List<Point>;

    constructor(waiting: owned<List<Waiting>>, closing: owned<List<Point>>) {
        design();
    }
}

export class Guard implements ImplicitlyCopyable {
    readonly scope: ScopeRef;
    readonly position: uint32;

    constructor(scope: ScopeRef, position: uint32) {
        design();
    }
}

export class Change implements ImplicitlyCopyable {
    readonly guard: Guard;
    readonly value: boolean;
    readonly unless: Guard | null;

    constructor(guard: Guard, value: boolean, unless: Guard | null) {
        design();
    }
}

export class EntryKey implements ImplicitlyCopyable {
    readonly owner: BodyStamp;
    readonly position: uint32;

    constructor(owner: BodyStamp, position: uint32) {
        design();
    }
}

export class Departure {
    readonly entry: EntryKey;
    readonly context: Context;
    readonly pending: Pending;
    readonly crossed: List<ScopeRef>;
    readonly changes: List<Change>;
    readonly arrival: Arrival;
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

// The same departure index addresses the projected entry, even for an empty exit.

export class Impossible implements ImplicitlyCopyable {}

export class Path {
    readonly transfer: Departure;
    readonly fault: SourceSite | null;

    constructor(transfer: owned<Departure>, fault: SourceSite | null) {
        design();
    }
}

// A normal continuation within the same construct owes no departure.
export class ContinueHere implements ImplicitlyCopyable {
    readonly next: Point;

    constructor(next: Point) {
        design();
    }
}

export type Outcome = ContinueHere | Path | Impossible;

export class Completed implements ImplicitlyCopyable {}

export class Failed implements ImplicitlyCopyable {}

export class Left implements ImplicitlyCopyable {}

export class Yes implements ImplicitlyCopyable {}

export class No implements ImplicitlyCopyable {}

export class Exhausted implements ImplicitlyCopyable {}

export class Closed implements ImplicitlyCopyable {}

export type Signal = Completed | Failed | Left | Yes | No | Exhausted | Closed;

export class Exit {
    readonly signal: Signal;
    readonly outcome: Outcome;

    constructor(signal: Signal, outcome: owned<Outcome>) {
        design();
    }
}

export class Outcomes {
    readonly context: Context;
    readonly exits: List<Exit>;

    constructor(context: owned<Context>, exits: owned<List<Exit>>) {
        design();
    }
}

export class Event {
    readonly phase: Phase;
    readonly site: SourceSite;
    readonly reachable: boolean;
    readonly check: Fault | null;
    readonly changes: List<Change>;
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

export class ValueDelivery implements ImplicitlyCopyable {}
export class ErrorDelivery implements ImplicitlyCopyable {}
export class RequestDelivery implements ImplicitlyCopyable {}
export class ExhaustedDelivery implements ImplicitlyCopyable {}

export type Delivery = ValueDelivery | ErrorDelivery | RequestDelivery | ExhaustedDelivery;

export class Resumption {
    readonly context: uint32;
    readonly outstanding: BindingRef | null;
    readonly offer: BindingRef | null;
    readonly live: List<BindingRef>;
    readonly support: List<Support>;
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

export class Suspension {
    readonly point: Point;
    readonly turnRequired: boolean;
    readonly cancellable: boolean;
    readonly ready: Point;
    readonly pending: Point;
    readonly resume: Point;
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
