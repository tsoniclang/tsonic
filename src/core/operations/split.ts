import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Operand, Taken } from "../storage/place.js";
import type { SlotId } from "../storage/slot.js";

// Takes a loan of an array, a list or a slice and makes two loans of a slice with the same access: the elements before `at`,
// and those from `at` on. It fails if there are fewer elements than `at`.
export class Split implements ImplicitlyCopyable {
    // Both are temporaries, also for a half that the program does not name.
    readonly first: SlotId;
    readonly second: SlotId;
    readonly source: Taken;
    readonly at: Operand;
    readonly fails: boolean;

    constructor(first: SlotId, second: SlotId, source: Taken, at: Operand, fails: boolean) {
        this.first = first;
        this.second = second;
        this.source = source;
        this.at = at;
        this.fails = fails;
    }
}
