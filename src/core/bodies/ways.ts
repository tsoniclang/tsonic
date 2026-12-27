import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";

import type { Id } from "../../base/identity/id.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { Block } from "../storage/block.js";
import type { LoopId } from "../storage/marks.js";
import type { SlotId } from "../storage/slot.js";
import type { Edge } from "./edge.js";
import type { ActionId } from "./release.js";
import type { FrameId } from "./verified.js";

export type BlockId = Id<Block>;
export type StartId = Id<Start>;
export type WaitingId = Id<Waiting>;
export type ClosingId = Id<Closing>;
export type RouteId = Id<Route>;
export type ProofId = Id<Proof>;

// A block occurrence has its own identity even when two empty blocks have equal ranges.

export class EnterBody implements ImplicitlyCopyable { constructor() {} }

export class Empty implements ImplicitlyCopyable {
    readonly block: BlockId;

    constructor(block: BlockId) { this.block = block; }
}

export class Replace implements ImplicitlyCopyable {
    readonly write: OperationId;

    constructor(write: OperationId) { this.write = write; }
}

export class Shorten implements ImplicitlyCopyable {
    readonly call: OperationId;

    constructor(call: OperationId) { this.call = call; }
}

export class Suspend implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) { this.operation = operation; }
}

export class FailedEnd implements ImplicitlyCopyable {
    readonly action: ActionId;

    constructor(action: ActionId) { this.action = action; }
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

    constructor(protect: OperationId, reason: Reason, resume: RouteId, parent: WaitingId | null, closing: ClosingId | null) {
        this.protect = protect;
        this.reason = reason;
        this.resume = resume;
        this.parent = parent;
        this.closing = closing;
    }
}

export class Void implements ImplicitlyCopyable { constructor() {} }

export class Value implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly type: TypeId;
    readonly mode: PassingMode;

    constructor(slot: SlotId, type: TypeId, mode: PassingMode) {
        this.slot = slot;
        this.type = type;
        this.mode = mode;
    }
}

export type Result = Void | Value;

export class Normal implements ImplicitlyCopyable { constructor() {} }

export class Returning implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) { this.result = result; }
}

export class Raising implements ImplicitlyCopyable {
    readonly error: SlotId;

    constructor(error: SlotId) { this.error = error; }
}

export class Breaking implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class Continuing implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class ClosingBody implements ImplicitlyCopyable {
    readonly error: SlotId | null;

    constructor(error: SlotId | null) { this.error = error; }
}

export type Reason = Normal | Returning | Raising | Breaking | Continuing | ClosingBody;

export class Unreachable implements ImplicitlyCopyable { constructor() {} }

export class ExcludedArm implements ImplicitlyCopyable { constructor() {} }

export class ResolvedEffect implements ImplicitlyCopyable { constructor() {} }

export class ProvedCheck implements ImplicitlyCopyable { constructor() {} }

export class NoSuchOutcome implements ImplicitlyCopyable { constructor() {} }

export type Proof = Unreachable | ExcludedArm | ResolvedEffect | ProvedCheck | NoSuchOutcome;

export class Impossible implements ImplicitlyCopyable {
    readonly proof: ProofId;

    constructor(proof: ProofId) { this.proof = proof; }
}

export class Possible implements ImplicitlyCopyable {
    readonly route: RouteId;

    constructor(route: RouteId) { this.route = route; }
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

    constructor(block: BlockId) { this.block = block; }
}

export class Next implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) { this.operation = operation; }
}

export class Completed implements ImplicitlyCopyable {
    readonly operation: OperationId;

    constructor(operation: OperationId) { this.operation = operation; }
}

export class LoopBody implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class LoopStep implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
}

export class AfterLoop implements ImplicitlyCopyable {
    readonly loop: LoopId;

    constructor(loop: LoopId) { this.loop = loop; }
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

    constructor(waiting: WaitingId) { this.waiting = waiting; }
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

    constructor(waiting: WaitingId) { this.waiting = waiting; }
}

export class Caller implements ImplicitlyCopyable {
    readonly result: Result;

    constructor(result: Result) { this.result = result; }
}

export class CallerError implements ImplicitlyCopyable {
    readonly error: SlotId;

    constructor(error: SlotId) { this.error = error; }
}

export class Closer implements ImplicitlyCopyable {
    readonly error: SlotId | null;

    constructor(error: SlotId | null) { this.error = error; }
}

export class Stop implements ImplicitlyCopyable { constructor() {} }

export type Destination = First | Next | Completed | LoopBody | LoopStep | AfterLoop | Handler | Finalizer
    | Paused | ResumeWaiting | Caller | CallerError | Closer | Stop;

const nothing: uint32 = 0;
const failing: uint32 = 1;
const completing: uint32 = 2;
const reached: uint32 = 4;

// Which operations of a template control can reach, and how it can leave them. A way is missing only if no type can take it.
export class Ways {
    private rows: Uint32Vector;
    // For a `Scope`, one more than the first operation at which leaving it can end with an error. Zero if there is none.
    private exits: Uint32Vector;

    constructor() {
        this.rows = new Uint32Vector(0xffff_ffff);
        this.exits = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 { return this.rows.count(); }

    // The next operation, which no type can reach.
    skip(this: mut<Ways>): void {
        this.rows.append(nothing);
        this.exits.append(0);
    }

    // The next operation. An error can come from the operation or from what it releases.
    add(this: mut<Ways>, fails: boolean, completes: boolean, exit: uint32): void {
        this.rows.append(reached + (fails ? failing : nothing) + (completes ? completing : nothing));
        this.exits.append(exit);
    }

    // An operation without a way can be reached all the same: a call that never ends.
    reached(id: OperationId): boolean { return (this.rows.at(id.position) & reached) !== 0; }
    fails(id: OperationId): boolean { return (this.rows.at(id.position) & failing) !== 0; }
    completes(id: OperationId): boolean { return (this.rows.at(id.position) & completing) !== 0; }
    exit(id: OperationId): uint32 { return this.exits.at(id.position); }
}
