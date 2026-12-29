/** [lld]
 * Owns: the unions `Activity` and `Detached`, `Departure`
 */

import { design } from "../../design.js";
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
        design();
    }
}

export class Steps implements ImplicitlyCopyable {
    readonly cursor: Cursor;

    constructor(cursor: Cursor) {
        design();
    }
}

export class InScope implements ImplicitlyCopyable {
    readonly mark: ScopeId;
    readonly body: Block;

    constructor(mark: ScopeId, body: Block) {
        design();
    }
}

export class InChoice implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class InLoop implements ImplicitlyCopyable {
    readonly loop: Loop;
    readonly part: LoopPart;
    readonly cursor: uint32;

    constructor(loop: Loop, part: LoopPart, cursor: uint32) {
        design();
    }
}

export class InBody implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) {
        design();
    }
}

export class InHandler implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) {
        design();
    }
}

export class InFinalizer implements ImplicitlyCopyable {
    readonly protect: Protect;
    readonly waiting: WaitingId;
    readonly departure: Departure;
    readonly error: ErrorValue | null;

    constructor(protect: Protect, waiting: WaitingId, departure: Departure, error: ErrorValue | null) {
        design();
    }
}

export class Held implements ImplicitlyCopyable {
    readonly place: CellPlace;
    readonly value: Cell;

    readonly occupied: RemainingPartsId | null;

    constructor(place: CellPlace, value: Cell, occupied: RemainingPartsId | null) {
        design();
    }
}

export class Installing implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly place: CellPlace;
    readonly value: Cell;

    readonly type: TypeId;

    constructor(operation: OperationId, place: CellPlace, value: Cell, type: TypeId) {
        design();
    }
}

export class Shrinking implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly list: ObjectId;
    readonly type: TypeId;
    readonly left: uint32;

    constructor(operation: OperationId, list: ObjectId, type: TypeId, left: uint32) {
        design();
    }
}

export type Detached = Held | Installing | Shrinking;

export class Selected implements ImplicitlyCopyable {
    readonly then: ActionId | null;

    constructor(then: ActionId | null) {
        design();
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
        design();
    }

    advance(): Draining {
        design();
    }
}

export class Discarding implements ImplicitlyCopyable {
    readonly location: CellPlace;
    readonly type: TypeId;
    readonly position: uint32;

    constructor(location: CellPlace, type: TypeId, position: uint32) {
        design();
    }
}

export class Elements implements ImplicitlyCopyable {
    readonly object: ObjectId;
    readonly type: TypeId;
    readonly left: uint32;

    constructor(object: ObjectId, type: TypeId, left: uint32) {
        design();
    }
}

export class Captures implements ImplicitlyCopyable {
    readonly environment: ObjectId;
    readonly closure: ClosureId;
    readonly left: uint32;

    constructor(environment: ObjectId, closure: ClosureId, left: uint32) {
        design();
    }
}

export class Growth implements ImplicitlyCopyable {
    readonly list: ObjectId;
    readonly count: uint32;
    readonly fill: Cell;
    readonly clone: InstanceId;

    constructor(list: ObjectId, count: uint32, fill: Cell, clone: InstanceId) {
        design();
    }
}

export class Calling implements ImplicitlyCopyable {
    readonly result: SlotId | null;

    readonly growth: Growth | null;

    constructor(result: SlotId | null, growth: Growth | null) {
        design();
    }
}

export class Hooked implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export class Requested implements ImplicitlyCopyable {
    constructor() {
        design();
    }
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
