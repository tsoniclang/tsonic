/** [lld]
 * Owns: Transfer, copy, lending, replacement and address stability
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { PlaceId, Taken } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

export class Move implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;

    constructor(result: SlotId, place: PlaceId) {
        design();
    }
}

export class Copy implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;

    constructor(result: SlotId, place: PlaceId) {
        design();
    }
}

export class Borrow implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly access: PassingMode;
    readonly view: TypeId;

    constructor(result: SlotId, place: PlaceId, access: PassingMode, view: TypeId) {
        design();
    }
}

export class Write implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly value: Taken;
    readonly view: TypeId | null;

    constructor(place: PlaceId, value: Taken, view: TypeId | null) {
        design();
    }
}

export class Pin implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;

    constructor(result: SlotId, place: PlaceId) {
        design();
    }
}

export class Unpin implements ImplicitlyCopyable {
    readonly pin: SlotId;

    constructor(pin: SlotId) {
        design();
    }
}

export type Transfer = Move | Copy | Borrow | Write | Pin | Unpin;
