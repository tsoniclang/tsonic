import type { Block } from "../../core/storage/block.js";
import type { BreakExit, ContinueExit, Loop, Protect, ReturnExit } from "../../core/operations/control.js";
import type { Edge } from "../../core/bodies/edge.js";
import type { ClosureId } from "../../core/storage/key.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { ReleaseListId } from "../../core/bodies/release.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Write } from "../../core/operations/transfer.js";
import type { Cursor, LoopPart } from "../../core/bodies/walk.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Cell, CellPlace, ErrorValue, ObjectId } from "./value.js";

class ScopeEnd implements ImplicitlyCopyable {
    constructor() {}
}

export type { ScopeEnd };
export const scopeEnd = new ScopeEnd();

// An operation has failed or thrown.
export class Failing implements ImplicitlyCopyable {
    readonly error: ErrorValue;

    constructor(error: ErrorValue) { this.error = error; }
}

// A release after the operation has failed. The error took the place of the first goal.
export class Breaking implements ImplicitlyCopyable {
    readonly error: ErrorValue;

    constructor(error: ErrorValue) { this.error = error; }
}

export type Goal = ScopeEnd | ReturnExit | BreakExit | ContinueExit | Failing | Breaking;

// Control on its way out.
export class Departure implements ImplicitlyCopyable {
    readonly edge: Edge;
    readonly goal: Goal;

    constructor(edge: Edge, goal: Goal) {
        this.edge = edge;
        this.goal = goal;
    }
}

export class Steps implements ImplicitlyCopyable {
    readonly cursor: Cursor;

    constructor(cursor: Cursor) { this.cursor = cursor; }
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

    constructor(loop: Loop, part: LoopPart) {
        this.loop = loop;
        this.part = part;
    }
}

export class InBody implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) { this.protect = protect; }
}

export class InHandler implements ImplicitlyCopyable {
    readonly protect: Protect;

    constructor(protect: Protect) { this.protect = protect; }
}

export class InFinalizer implements ImplicitlyCopyable {
    readonly protect: Protect;
    // What goes on if the finalizer ends normally.
    readonly waiting: Departure | null;

    constructor(protect: Protect, waiting: Departure | null) {
        this.protect = protect;
        this.waiting = waiting;
    }
}

// The new value of a `Write` is stored after the release of the previous one.
export class Replacing implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly write: Write;

    constructor(operation: OperationId, write: Write) {
        this.operation = operation;
        this.write = write;
    }
}

// The new value of a map is stored after the release of the one that had the same key.
export class Installing implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly place: CellPlace;
    readonly value: Cell;

    constructor(operation: OperationId, place: CellPlace, value: Cell) {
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

// The list of an `Either`. The list around it goes on.
export class Selected implements ImplicitlyCopyable {
    constructor() {}
}

export type Continuing = Departure | Replacing | Installing | Shrinking | Selected;

export class Draining implements ImplicitlyCopyable {
    // What is still to be released.
    readonly list: ReleaseListId | null;
    readonly then: Continuing;
    // The last error of a release of the whole list.
    readonly error: ErrorValue | null;

    constructor(list: ReleaseListId | null, then: Continuing, error: ErrorValue | null) {
        this.list = list;
        this.then = then;
        this.error = error;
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

// The result goes into a slot of the body that called.
export class Calling implements ImplicitlyCopyable {
    readonly result: SlotId | null;

    constructor(result: SlotId | null) { this.result = result; }
}

export class Hooked implements ImplicitlyCopyable {
    constructor() {}
}

export class Requested implements ImplicitlyCopyable {
    constructor() {}
}

export type Activity = Steps | InScope | InChoice | InLoop | InBody | InHandler | InFinalizer | Draining | Discarding
    | Elements | Captures | Calling | Hooked | Requested;
