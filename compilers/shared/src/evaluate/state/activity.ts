import type { Block } from "../../core/storage/block.js";
import type { Loop, Protect } from "../../core/operations/control.js";
import type { ClosureId, InstanceId } from "../../core/storage/key.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { RouteId, StartId, WaitingId, ActionId, RemainingPartsId } from "../../core/bodies/release.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Cursor, LoopPart } from "../../core/bodies/walk.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Cell, CellPlace, ErrorValue, ObjectId } from "./value.js";

export class Departure implements ImplicitlyCopyable {
    readonly start: StartId;
    readonly route: RouteId;

    constructor(start: StartId, route: RouteId) {
        this.start = start;
        this.route = route;
    }
}

export class Steps implements ImplicitlyCopyable {
    readonly cursor: Cursor;

    constructor(cursor: Cursor) {
        this.cursor = cursor;
    }
}

export class InScope implements ImplicitlyCopyable {
    readonly mark: ScopeId;
    readonly body: Block;

    constructor(mark: ScopeId, body: Block) {
        this.mark = mark;
        this.body = body;
    }
}

export class InChoice implements ImplicitlyCopyable {
    constructor() {}
}

export class InLoop implements ImplicitlyCopyable {
    readonly loop: Loop;
    readonly part: LoopPart;
    readonly cursor: uint32;

    constructor(loop: Loop, part: LoopPart, cursor: uint32) {
        this.cursor = cursor;
        this.loop = loop;
        this.part = part;
    }
}

export class InBody implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) {
        this.protect = protect;
    }
}

export class InHandler implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) {
        this.protect = protect;
    }
}

export class InFinalizer implements ImplicitlyCopyable {
    readonly protect: Protect;
    readonly waiting: WaitingId;
    readonly departure: Departure;
    readonly error: ErrorValue | null;

    constructor(protect: Protect, waiting: WaitingId, departure: Departure, error: ErrorValue | null) {
        this.protect = protect;
        this.waiting = waiting;
        this.departure = departure;
        this.error = error;
    }
}

// The location and value are held across the old owner's cleanup.
export class Held implements ImplicitlyCopyable {
    readonly place: CellPlace;
    readonly value: Cell;

    readonly occupied: RemainingPartsId | null;

    constructor(place: CellPlace, value: Cell, occupied: RemainingPartsId | null) {
        this.occupied = occupied;
        this.place = place;
        this.value = value;
    }
}

// The new value of a map is stored after the release of the one that had the same key.
export class Installing implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly place: CellPlace;
    readonly value: Cell;

    readonly type: TypeId;

    constructor(operation: OperationId, place: CellPlace, value: Cell, type: TypeId) {
        this.type = type;
        this.operation = operation;
        this.place = place;
        this.value = value;
    }
}

// The elements of a list from `left` on are released, and the last one comes first. Then the operation is complete.
export class Shrinking implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly list: ObjectId;
    // The type of an element.
    readonly type: TypeId;
    readonly left: uint32;

    constructor(operation: OperationId, list: ObjectId, type: TypeId, left: uint32) {
        this.operation = operation;
        this.list = list;
        this.type = type;
        this.left = left;
    }
}

export type Detached = Held | Installing | Shrinking;

export class Selected implements ImplicitlyCopyable {
    readonly then: ActionId | null;

    constructor(then: ActionId | null) {
        this.then = then;
    }
}

export class Draining implements ImplicitlyCopyable {
    readonly departure: Departure;
    readonly action: ActionId | null;
    readonly cursor: uint32;
    readonly detached: Detached | null;
    readonly error: ErrorValue | null;

    constructor(
        departure: Departure,
        action: ActionId | null,
        cursor: uint32,
        detached: Detached | null,
        error: ErrorValue | null,
    ) {
        this.departure = departure;
        this.action = action;
        this.cursor = cursor;
        this.detached = detached;
        this.error = error;
    }

    advance(): Draining {
        return new Draining(this.departure, this.action, this.cursor + 1, this.detached, this.error);
    }
}

// Position 0 is the hook, and then come the parts.
export class Discarding implements ImplicitlyCopyable {
    readonly location: CellPlace;
    readonly type: TypeId;
    readonly position: uint32;

    constructor(location: CellPlace, type: TypeId, position: uint32) {
        this.location = location;
        this.type = type;
        this.position = position;
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly object: ObjectId;
    readonly type: TypeId;
    readonly left: uint32;

    constructor(object: ObjectId, type: TypeId, left: uint32) {
        this.object = object;
        this.type = type;
        this.left = left;
    }
}

export class Captures implements ImplicitlyCopyable {
    readonly environment: ObjectId;
    readonly closure: ClosureId;
    readonly left: uint32;

    constructor(environment: ObjectId, closure: ClosureId, left: uint32) {
        this.environment = environment;
        this.closure = closure;
        this.left = left;
    }
}

export class Growth implements ImplicitlyCopyable {
    readonly list: ObjectId;
    readonly count: uint32;
    readonly fill: Cell;
    readonly clone: InstanceId;

    constructor(list: ObjectId, count: uint32, fill: Cell, clone: InstanceId) {
        this.list = list;
        this.count = count;
        this.fill = fill;
        this.clone = clone;
    }
}

// The result goes into a slot of the body that called.
export class Calling implements ImplicitlyCopyable {
    readonly result: SlotId | null;

    readonly growth: Growth | null;

    constructor(result: SlotId | null, growth: Growth | null) {
        this.result = result;
        this.growth = growth;
    }
}

export class Hooked implements ImplicitlyCopyable {
    constructor() {}
}

export class Requested implements ImplicitlyCopyable {
    constructor() {}
}

export type Activity =
    | Steps
    | InScope
    | InChoice
    | InLoop
    | InBody
    | InHandler
    | InFinalizer
    | Selected
    | Draining
    | Discarding
    | Elements
    | Captures
    | Calling
    | Hooked
    | Requested;
