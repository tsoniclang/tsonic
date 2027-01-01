/** [lld]
 * Owns: the union `Outcome`, `Trail`
 */

import { design } from "../../design.js";
import type { InstanceId, ModuleConstantId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import type { owned, ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Shortage } from "./account.js";
import type { Cell, TrailId } from "./value.js";

export class Trail {
    instance: InstanceId | null;

    constructor() {
        design();
    }

    add(this: mut<Trail>, origin: Origin): void {
        design();
    }
    count(): uint32 {
        design();
    }
    at(position: uint32): Origin {
        design();
    }
}

export class Produced implements ImplicitlyCopyable {
    readonly value: Cell;
    readonly type: TypeId | null;

    constructor(value: Cell, type: TypeId | null) {
        design();
    }
}

export class NeededInstance implements ImplicitlyCopyable {
    readonly instance: InstanceId;

    constructor(instance: InstanceId) {
        design();
    }
}

export class NeededConstant implements ImplicitlyCopyable {
    readonly constant: ModuleConstantId;

    constructor(constant: ModuleConstantId) {
        design();
    }
}

export class Prohibited implements ImplicitlyCopyable {
    readonly trail: TrailId | null;
    readonly made: boolean;
    readonly member: TypeId | null;

    constructor(trail: TrailId | null, made: boolean, member: TypeId | null) {
        design();
    }
}

export class Escaped implements ImplicitlyCopyable {
    readonly fault: Fault;
    readonly text: string;
    readonly trail: TrailId;

    constructor(fault: Fault, text: owned<string>, trail: TrailId) {
        design();
    }
}

export class Refused implements ImplicitlyCopyable {
    readonly shortage: Shortage;
    readonly trail: TrailId | null;

    constructor(shortage: Shortage, trail: TrailId | null) {
        design();
    }
}

export type Outcome = Produced | NeededInstance | NeededConstant | Prohibited | Escaped | Refused;
