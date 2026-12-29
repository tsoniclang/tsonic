/** [lld]
 * Owns: The packed layouts of a program and the places whose address is needed
 * Excludes: Computing a layout
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import type { PackedPlacement } from "../../core/storage/packed.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type borrow, type ImplicitlyCopyable, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export class AddressDemand implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly place: PlaceId;
    readonly origin: Origin;
    readonly required: uint32;

    constructor(operation: OperationId, place: PlaceId, origin: Origin, required: uint32) {
        design();
    }
}

export class PackedStorage {
    constructor() {
        design();
    }

    add(this: mut<PackedStorage>, plan: owned<PackedPlacement>): void {
        design();
    }

    packed(type: TypeId): borrow<PackedPlacement | null, this> {
        design();
    }

    record(this: mut<PackedStorage>, body: uint32, demand: AddressDemand): void {
        design();
    }

    addressCount(body: uint32): uint32 {
        design();
    }

    address(body: uint32, index: uint32): AddressDemand {
        design();
    }
}
