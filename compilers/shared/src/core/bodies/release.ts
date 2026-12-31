import type { Id } from "../../base/identity/id.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";
import type { LoopId, ScopeId } from "../storage/marks.js";
import type { PlaceId, Step, Taken } from "../storage/place.js";
import type { Run, VerifiedPool } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import type { Edge } from "./edge.js";
import type { BlockId, ProofId, Reason, Result } from "./ways.js";

// A failed end starts another departure. A suspended route points to a frame
// whose deliveries and close have starts of their own.
export type StartId = Id<Start>;
export type WaitingId = Id<Waiting>;
export type ClosingId = Id<Closing>;
export type RouteId = Id<Route>;

export class EnterBody implements ImplicitlyCopyable {
    constructor() {}
}

export class Empty implements ImplicitlyCopyable {
    readonly block: BlockId;

    constructor(block: BlockId) {
        this.block = block;
    }
}

export class Replace implements ImplicitlyCopyable {
    readonly write: OperationId;

    constructor(write: OperationId) {
        this.write = write;
    }
}

export class Shorten implements ImplicitlyCopyable {
    readonly call: OperationId;

    constructor(call: OperationId) {
        this.call = call;
    }
}

export class Suspend implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) {
        this.operation = operation;
    }
}

export class FailedEnd implements ImplicitlyCopyable {
    readonly action: ActionId;

    constructor(action: ActionId) {
        this.action = action;
    }
}

export type Site = EnterBody | Edge | Empty | Replace | Shorten | Suspend | FailedEnd;

export class Start implements ImplicitlyCopyable {
    readonly site: Site;
    readonly waiting: WaitingId | null;
    readonly closing: ClosingId | null;

    constructor(site: Site, waiting: WaitingId | null, closing: ClosingId | null) {
        this.site = site;
        this.waiting = waiting;
        this.closing = closing;
    }
}

export class Context implements ImplicitlyCopyable {
    readonly waiting: WaitingId | null;
    readonly closing: ClosingId | null;

    constructor(waiting: WaitingId | null, closing: ClosingId | null) {
        this.waiting = waiting;
        this.closing = closing;
    }
}

export class Closing implements ImplicitlyCopyable {
    readonly point: OperationId;
    readonly outer: ClosingId | null;

    constructor(point: OperationId, outer: ClosingId | null) {
        this.point = point;
        this.outer = outer;
    }
}

export class Waiting implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly reason: Reason;
    readonly resume: RouteId;
    readonly parent: WaitingId | null;
    readonly closing: ClosingId | null;

    constructor(
        protect: OperationId,
        reason: Reason,
        resume: RouteId,
        parent: WaitingId | null,
        closing: ClosingId | null,
    ) {
        this.protect = protect;
        this.reason = reason;
        this.resume = resume;
        this.parent = parent;
        this.closing = closing;
    }
}

export class Impossible implements ImplicitlyCopyable {
    readonly proof: ProofId;

    constructor(proof: ProofId) {
        this.proof = proof;
    }
}

export class Possible implements ImplicitlyCopyable {
    readonly route: RouteId;

    constructor(route: RouteId) {
        this.route = route;
    }
}

export type Answer = Impossible | Possible;

// A route with no remaining work still has a destination.

export class Route implements ImplicitlyCopyable {
    readonly reason: Reason;
    readonly first: ActionId | null;
    readonly to: Destination;

    constructor(reason: Reason, first: ActionId | null, to: Destination) {
        this.reason = reason;
        this.first = first;
        this.to = to;
    }
}

export class First implements ImplicitlyCopyable {
    readonly block: BlockId;

    constructor(block: BlockId) {
        this.block = block;
    }
}

export class Next implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) {
        this.operation = operation;
    }
}

export class Completed implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) {
        this.operation = operation;
    }
}

export class LoopBody implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        this.loop = loop;
    }
}

export class LoopStep implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        this.loop = loop;
    }
}

export class AfterLoop implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) {
        this.loop = loop;
    }
}

export class Handler implements ImplicitlyCopyable {
    readonly protect: OperationId;
    readonly error: SlotId;

    constructor(protect: OperationId, error: SlotId) {
        this.protect = protect;
        this.error = error;
    }
}

export class Finalizer implements ImplicitlyCopyable {
    readonly waiting: WaitingId;

    constructor(waiting: WaitingId) {
        this.waiting = waiting;
    }
}

export class Paused implements ImplicitlyCopyable {
    readonly point: OperationId;
    readonly frame: FrameId;

    constructor(point: OperationId, frame: FrameId) {
        this.point = point;
        this.frame = frame;
    }
}

export class ResumeWaiting implements ImplicitlyCopyable {
    readonly waiting: WaitingId;

    constructor(waiting: WaitingId) {
        this.waiting = waiting;
    }
}

export class Caller implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) {
        this.result = result;
    }
}

export class CallerError implements ImplicitlyCopyable {
    readonly error: SlotId;

    constructor(error: SlotId) {
        this.error = error;
    }
}

export class Closer implements ImplicitlyCopyable {
    readonly error: SlotId | null;

    constructor(error: SlotId | null) {
        this.error = error;
    }
}

export class Stop implements ImplicitlyCopyable {
    constructor() {}
}

export type Destination =
    | First
    | Next
    | Completed
    | LoopBody
    | LoopStep
    | AfterLoop
    | Handler
    | Finalizer
    | Paused
    | ResumeWaiting
    | Caller
    | CallerError
    | Closer
    | Stop;

export type FlagId = Id<Flag>;
export type ActionId = Id<Action>;
export type RemainingPartsId = Id<RemainingParts>;
export type ReplacementId = Id<Replacement>;

export class FlagChange implements ImplicitlyCopyable {
    readonly at: StartId | ActionId;
    readonly unless: FlagId | null;
    readonly flag: FlagId;
    readonly value: boolean;

    constructor(at: StartId | ActionId, unless: FlagId | null, flag: FlagId, value: boolean) {
        this.at = at;
        this.unless = unless;
        this.flag = flag;
        this.value = value;
    }
}

export class Flag implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly start: boolean;
    readonly changes: Run<FlagChange, VerifiedPool>;

    constructor(scope: ScopeId, start: boolean, changes: Run<FlagChange, VerifiedPool>) {
        this.scope = scope;
        this.start = start;
        this.changes = changes;
    }
}

export class Always implements ImplicitlyCopyable {
    constructor() {}
}

export const always = new Always();

export class IfReady implements ImplicitlyCopyable {
    constructor() {}
}

export const ifReady = new IfReady();

export class ByFlag implements ImplicitlyCopyable {
    readonly flag: FlagId;

    constructor(flag: FlagId) {
        this.flag = flag;
    }
}

export class Release implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly type: TypeId;
    readonly when: Always | ByFlag | IfReady;
    readonly plain: boolean;

    readonly construction: boolean;

    constructor(place: PlaceId, type: TypeId, when: Always | ByFlag | IfReady, plain: boolean, construction: boolean) {
        this.place = place;
        this.type = type;
        this.when = when;
        this.plain = plain;
        this.construction = construction;
    }
}

// Only a completed action follows then. Failure has its own start and active context.

export class Action implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly work: Work;
    readonly then: ActionId | null;
    readonly failure: Answer;
    readonly changes: Run<FlagChange, VerifiedPool>;

    constructor(
        scope: ScopeId,
        work: Work,
        then: ActionId | null,
        failure: Answer,
        changes: Run<FlagChange, VerifiedPool>,
    ) {
        this.scope = scope;
        this.work = work;
        this.then = then;
        this.failure = failure;
        this.changes = changes;
    }
}

export class RunEnd implements ImplicitlyCopyable {
    readonly step: Id<Release>;

    constructor(step: Id<Release>) {
        this.step = step;
    }
}

export class Select implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly yes: ActionId | null;
    readonly no: ActionId | null;

    constructor(flag: FlagId, yes: ActionId | null, no: ActionId | null) {
        this.flag = flag;
        this.yes = yes;
        this.no = no;
    }
}

export class Install implements ImplicitlyCopyable {
    readonly write: OperationId;
    readonly value: Taken;
    readonly place: PlaceId;

    constructor(write: OperationId, value: Taken, place: PlaceId) {
        this.write = write;
        this.value = value;
        this.place = place;
    }
}

export class EndRemaining implements ImplicitlyCopyable {
    readonly parts: RemainingPartsId;

    constructor(parts: RemainingPartsId) {
        this.parts = parts;
    }
}

export class Lose implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) {
        this.result = result;
    }
}

export type Work = RunEnd | Select | Install | EndRemaining | Lose;

export class Whole implements ImplicitlyCopyable {
    constructor() {}
}

export class Range implements ImplicitlyCopyable {
    readonly bounds: OperationId;

    constructor(bounds: OperationId) {
        this.bounds = bounds;
    }
}

export type LiveParts = Whole | Range;

class EndOrder implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: EndOrder): boolean {
        return this.label === other.label;
    }
}

export type { EndOrder };
export const reverseDeclaration = new EndOrder("ReverseDeclaration");
export const descendingIndex = new EndOrder("DescendingIndex");

export class RemainingParts implements ImplicitlyCopyable {
    readonly source: SlotId;
    readonly live: LiveParts;
    readonly order: EndOrder;

    constructor(source: SlotId, live: LiveParts, order: EndOrder) {
        this.source = source;
        this.live = live;
        this.order = order;
    }
}

export class ScopeExit implements ImplicitlyCopyable {
    readonly scope: ScopeId;
    readonly start: StartId;
    readonly first: ActionId | null;
    readonly after: ActionId | null;

    constructor(scope: ScopeId, start: StartId, first: ActionId | null, after: ActionId | null) {
        this.scope = scope;
        this.start = start;
        this.first = first;
        this.after = after;
    }
}

export class FirstStore implements ImplicitlyCopyable {
    constructor() {}
}

export class Occupied implements ImplicitlyCopyable {
    readonly parts: RemainingPartsId;

    constructor(parts: RemainingPartsId) {
        this.parts = parts;
    }
}

export class Conditional implements ImplicitlyCopyable {
    readonly flag: FlagId;
    readonly yes: ReplacementId;
    readonly no: ReplacementId;

    constructor(flag: FlagId, yes: ReplacementId, no: ReplacementId) {
        this.flag = flag;
        this.yes = yes;
        this.no = no;
    }
}

export type Replacement = FirstStore | Occupied | Conditional;

export class LivePath implements ImplicitlyCopyable {
    readonly supports: Run<Support, VerifiedPool>;
    readonly indices: Run<Slot, VerifiedPool>;
    readonly last: Run<Start, VerifiedPool>;
    readonly stableAddress: boolean;

    constructor(
        supports: Run<Support, VerifiedPool>,
        indices: Run<Slot, VerifiedPool>,
        last: Run<Start, VerifiedPool>,
        stableAddress: boolean,
    ) {
        this.supports = supports;
        this.indices = indices;
        this.last = last;
        this.stableAddress = stableAddress;
    }
}

export class LivePlace implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly owner: boolean;
    readonly parts: RemainingPartsId | null;
    readonly supports: Run<Support, VerifiedPool>;
    readonly indices: Run<Slot, VerifiedPool>;
    readonly last: Run<Start, VerifiedPool>;
    readonly stableAddress: boolean;

    constructor(place: PlaceId, owner: boolean, parts: RemainingPartsId | null, path: LivePath) {
        this.place = place;
        this.owner = owner;
        this.parts = parts;
        this.supports = path.supports;
        this.indices = path.indices;
        this.last = path.last;
        this.stableAddress = path.stableAddress;
    }
}

export type SupportId = Id<Support>;
export type FrameId = Id<Frame>;

export class SupportDetails implements ImplicitlyCopyable {
    readonly parent: SupportId | null;
    readonly through: Run<Step, VerifiedPool>;
    readonly needsParent: boolean;

    readonly reborrow: boolean;

    constructor(parent: SupportId | null, through: Run<Step, VerifiedPool>, needsParent: boolean, reborrow: boolean) {
        this.parent = parent;
        this.through = through;
        this.needsParent = needsParent;
        this.reborrow = reborrow;
    }
}

export class Support implements ImplicitlyCopyable {
    readonly at: PlaceId;
    readonly backing: PlaceId;
    readonly access: PassingMode;
    readonly parent: SupportId | null;
    readonly through: Run<Step, VerifiedPool>;
    readonly needsParent: boolean;
    readonly reborrow: boolean;

    // The original right, even when a later copy or forwarding slot has the value.
    readonly grant: OperationId | null;

    constructor(
        at: PlaceId,
        backing: PlaceId,
        access: PassingMode,
        details: SupportDetails,
        grant: OperationId | null,
    ) {
        this.grant = grant;
        this.at = at;
        this.backing = backing;
        this.access = access;
        this.parent = details.parent;
        this.through = details.through;
        this.needsParent = details.needsParent;
        this.reborrow = details.reborrow;
    }
}

class FrameSignal implements ImplicitlyCopyable {
    private readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: FrameSignal): boolean {
        return this.label === other.label;
    }
}

export type { FrameSignal };
export const frameValue = new FrameSignal("Value");
export const frameError = new FrameSignal("Error");
export const frameRequest = new FrameSignal("Request");
export const frameExhausted = new FrameSignal("Exhausted");

export class FrameDelivery implements ImplicitlyCopyable {
    readonly kind: FrameSignal;
    readonly start: StartId;

    constructor(kind: FrameSignal, start: StartId) {
        this.kind = kind;
        this.start = start;
    }
}

export class FrameDetails implements ImplicitlyCopyable {
    readonly outstanding: SlotId | null;
    readonly ready: SlotId | null;
    readonly deliveries: Run<FrameDelivery, VerifiedPool>;
    readonly close: StartId;

    constructor(
        outstanding: SlotId | null,
        ready: SlotId | null,
        deliveries: Run<FrameDelivery, VerifiedPool>,
        close: StartId,
    ) {
        this.outstanding = outstanding;
        this.ready = ready;
        this.deliveries = deliveries;
        this.close = close;
    }
}

export class Frame implements ImplicitlyCopyable {
    readonly point: OperationId;
    readonly live: Run<LivePlace, VerifiedPool>;
    readonly waiting: WaitingId | null;
    readonly outstanding: SlotId | null;
    readonly ready: SlotId | null;
    readonly deliveries: Run<FrameDelivery, VerifiedPool>;
    readonly close: StartId;

    constructor(
        point: OperationId,
        live: Run<LivePlace, VerifiedPool>,
        waiting: WaitingId | null,
        details: FrameDetails,
    ) {
        this.point = point;
        this.live = live;
        this.waiting = waiting;
        this.outstanding = details.outstanding;
        this.ready = details.ready;
        this.deliveries = details.deliveries;
        this.close = details.close;
    }
}
