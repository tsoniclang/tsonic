import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { SlotId } from "@core/storage/slot";
import { Error, type mut, type uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import type { ExpressionId } from "./expression.js";

// Where the slots of one body are. Every expression here can be used more than once.
export class Storage {
    // One more than the position of an expression, or zero.
    private homes: Uint32Vector;
    private keys: Uint32Vector;
    private boxes: Uint32Vector;

    constructor(slots: uint32) {
        this.homes = zeros(slots);
        this.keys = zeros(slots);
        this.boxes = zeros(slots);
    }

    // For a value the variable, or the element of the array that holds it. For a loan its referent, or the base of the address.
    place(this: mut<Storage>, slot: SlotId, home: ExpressionId): void {
        this.homes.replace(slot.position, home.position + 1);
    }
    setKey(this: mut<Storage>, slot: SlotId, key: ExpressionId): void {
        this.keys.replace(slot.position, key.position + 1);
    }

    // The array with one element that holds the slot.
    setBox(this: mut<Storage>, slot: SlotId, box: ExpressionId): void {
        this.boxes.replace(slot.position, box.position + 1);
    }

    has(slot: SlotId): boolean {
        return this.homes.at(slot.position) !== 0;
    }
    home(slot: SlotId): ExpressionId {
        return this.known(this.homes, slot);
    }
    key(slot: SlotId): ExpressionId {
        return this.known(this.keys, slot);
    }

    box(slot: SlotId): ExpressionId {
        return this.known(this.boxes, slot);
    }

    private known(table: Uint32Vector, slot: SlotId): ExpressionId {
        const position = table.at(slot.position);
        if (position === 0) {
            throw new Error("The slot has no storage yet");
        }
        return new Id<Expression>(position - 1);
    }
}
