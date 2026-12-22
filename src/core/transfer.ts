import type { ImplicitlyCopyable } from "../platform/core.js";
import type { PassingMode } from "../types/type-rows.js";
import type { PlaceId, Taken } from "./place.js";
import type { SlotId } from "./slot.js";

// The place is empty afterwards. If it ends in an `ArmStep`, the whole union is empty.
export class Move implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;

    constructor(result: SlotId, place: PlaceId) {
        this.result = result;
        this.place = place;
    }
}

// `written` is true for `copy(x)`. It needs less of the type than an implicit copy.
export class Copy implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly written: boolean;

    constructor(result: SlotId, place: PlaceId, written: boolean) {
        this.result = result;
        this.place = place;
        this.written = written;
    }
}

export class Borrow implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;
    readonly access: PassingMode;

    constructor(result: SlotId, place: PlaceId, access: PassingMode) {
        this.result = result;
        this.place = place;
        this.access = access;
    }
}

export class Write implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly value: Taken;

    constructor(place: PlaceId, value: Taken) {
        this.place = place;
        this.value = value;
    }
}

export type Transfer = Move | Copy | Borrow | Write;
