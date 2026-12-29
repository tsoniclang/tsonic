/** [lld]
 * Owns: Use occurrences, dependencies, required storage and dead silent results
 * Excludes: choosing a native representation
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { type Subject, type Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";

export function lentSlots(body: BodyRows): Uint32Vector {
    design();
}

export class SlotNumbers {
    constructor(count: uint32) {
        design();
    }
    at(slot: SlotId): uint32 {
        design();
    }
    set(this: mut<SlotNumbers>, slot: SlotId, value: uint32): void {
        design();
    }
    add(this: mut<SlotNumbers>, slot: SlotId): void {
        design();
    }
}

export function whole(body: Body, subject: Subject): SlotId | null {
    design();
}

export function base(body: Body, subject: Subject): SlotId | null {
    design();
}

export class SlotAccess {
    reads: SlotNumbers;
    order: SlotNumbers;
    writes: SlotNumbers;
    kept: SlotNumbers;

    constructor(code: Verified) {
        design();
    }

    observer(slot: SlotId): OperationId | null {
        design();
    }

    sole(slot: SlotId): boolean {
        design();
    }
    spares(id: OperationId): boolean {
        design();
    }
}
