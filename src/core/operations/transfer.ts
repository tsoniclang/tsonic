import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { PlaceId, Taken } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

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
    // What the checker knows of the type in the place. Only verify reads it.
    readonly view: TypeId;

    constructor(result: SlotId, place: PlaceId, access: PassingMode, view: TypeId) {
        this.result = result;
        this.place = place;
        this.access = access;
        this.view = view;
    }
}

export class Write implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly value: Taken;
    // What the checker knows of the type of the value that was there. Null if that is only the type of the place.
    readonly view: TypeId | null;

    constructor(place: PlaceId, value: Taken, view: TypeId | null) {
        this.place = place;
        this.value = value;
        this.view = view;
    }
}

// Holds a place until the `Unpin`. Nothing may change, move or end the place or something around it. A change inside is
// allowed. This is no access, and a target does nothing for it.
export class Pin implements ImplicitlyCopyable {
    readonly result: SlotId;
    readonly place: PlaceId;

    constructor(result: SlotId, place: PlaceId) {
        this.result = result;
        this.place = place;
    }
}

export class Unpin implements ImplicitlyCopyable {
    readonly pin: SlotId;

    constructor(pin: SlotId) { this.pin = pin; }
}

export type Transfer = Move | Copy | Borrow | Write | Pin | Unpin;
