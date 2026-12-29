import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { Run, BodyPool } from "../storage/run.js";
import type { Slot, SlotId } from "../storage/slot.js";
import { Split } from "./split.js";

// Takes a record or an object of a class and gives each field to a slot, in the order of the layout. No hook runs.
export class Unpack implements ImplicitlyCopyable {
    readonly value: SlotId;
    readonly parts: Run<Slot, BodyPool>;

    constructor(value: SlotId, parts: Run<Slot, BodyPool>) {
        this.value = value;
        this.parts = parts;
    }
}

// An element that a pattern names.
export class NamedElement implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly slot: SlotId;

    constructor(position: uint32, slot: SlotId) {
        this.position = position;
        this.slot = slot;
    }
}

// The slots for what a pattern does not name.
export class OtherElements implements ImplicitlyCopyable {
    // The elements in gaps, and without a `tail` also those behind the last position.
    readonly skipped: SlotId | null;
    // A list of the elements behind the last position.
    readonly tail: SlotId | null;

    constructor(skipped: SlotId | null, tail: SlotId | null) {
        this.skipped = skipped;
        this.tail = tail;
    }
}

// Takes an array or a list and gives the elements that are there. It does not fail if there are fewer than the pattern has
// positions: `count` says how many the list had, and a named slot of a list has the type with `null`.
export class UnpackList implements ImplicitlyCopyable {
    readonly value: SlotId;
    // Null for an array.
    readonly count: SlotId | null;
    // The number of positions in the pattern.
    readonly width: uint32;
    // The positions rise.
    readonly named: Run<NamedElement, BodyPool>;
    readonly others: OtherElements;

    constructor(
        value: SlotId,
        count: SlotId | null,
        width: uint32,
        named: Run<NamedElement, BodyPool>,
        others: OtherElements,
    ) {
        this.value = value;
        this.count = count;
        this.width = width;
        this.named = named;
        this.others = others;
    }
}

// The operations that fill several slots.
export type Parts = Unpack | UnpackList | Split;

// The value that the operation takes apart.
export function partsOf(operation: Parts): SlotId {
    if (is<Unpack>(operation)) {
        return operation.value;
    }
    return is<Split>(operation) ? operation.source : operation.value;
}
