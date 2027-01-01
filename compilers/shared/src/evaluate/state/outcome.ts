import type { InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { owned, ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { Fault } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Shortage } from "./account.js";
import type { Cell, TrailId } from "./value.js";

// The operation, then the calls that led to it, from the inside out.
export class Trail {
    // The instance of the operation. Null for the body of the request.
    instance: InstanceId | null;
    private origins: List<Origin>;

    constructor() {
        this.instance = null;
        this.origins = createList<Origin>();
    }

    add(this: mut<Trail>, origin: Origin): void {
        appendRow(this.origins, origin);
    }
    count(): uint32 {
        return rowCount(this.origins);
    }
    at(position: uint32): Origin {
        return rowAt(this.origins, position);
    }
}

// The body returned. A body without a result gives an empty cell.
export class Produced implements ImplicitlyCopyable {
    readonly value: Cell;
    readonly type: TypeId | null;

    constructor(value: Cell, type: TypeId | null) {
        this.value = value;
        this.type = type;
    }
}

// The driver provides what is needed and runs the same machine again.
export class NeededInstance implements ImplicitlyCopyable {
    readonly instance: InstanceId;

    constructor(instance: InstanceId) {
        this.instance = instance;
    }
}

export class NeededConstant implements ImplicitlyCopyable {
    readonly constant: ModuleConstantId;

    constructor(constant: ModuleConstantId) {
        this.constant = constant;
    }
}

// The trails of the outcomes are in the machine. A result that cannot be a constant has none.
export class Prohibited implements ImplicitlyCopyable {
    readonly trail: TrailId | null;
    // It came to a `code`.
    readonly made: boolean;
    // The member of its union that a value is. A test around the request says that it is another one.
    readonly member: TypeId | null;

    constructor(trail: TrailId | null, made: boolean, member: TypeId | null) {
        this.trail = trail;
        this.made = made;
        this.member = member;
    }
}

export class Escaped implements ImplicitlyCopyable {
    readonly fault: Fault;
    readonly text: string;
    readonly trail: TrailId;

    constructor(fault: Fault, text: owned<string>, trail: TrailId) {
        this.fault = fault;
        this.text = text;
        this.trail = trail;
    }
}

export class Refused implements ImplicitlyCopyable {
    readonly shortage: Shortage;
    readonly trail: TrailId | null;

    constructor(shortage: Shortage, trail: TrailId | null) {
        this.shortage = shortage;
        this.trail = trail;
    }
}

export type Outcome = Produced | NeededInstance | NeededConstant | Prohibited | Escaped | Refused;
