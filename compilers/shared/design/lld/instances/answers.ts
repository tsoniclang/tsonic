/** [lld]
 * Owns: A truth value without a name with what holds for each of its answers, and the sides of an open choice
 * Excludes: Which side runs
 */

import { design } from "../design.js";
import type { SlotId } from "../core/storage/slot.js";
import { Fork, Paths } from "../flow/paths.js";
import type { Region } from "../flow/regions.js";
import { type mut, type owned, type uint32 } from "../platform/core.js";
import type { TypeRow } from "../types/rows/type-rows.js";

export type States = Paths<Region, TypeRow>;
export type Answers = Fork<Region, TypeRow>;

export class Answer {
    slot: SlotId;
    answers: Answers;
    readonly seen: uint32;

    constructor(slot: SlotId, answers: owned<Answers>, seen: uint32) {
        design();
    }
}

export class Branch {
    readonly test: Answers;
    after: States;
    slot: SlotId | null;
    answers: Answers;
    sides: uint32;

    constructor(test: owned<Answers>) {
        design();
    }

    meet(this: mut<Branch>, slot: SlotId | null): boolean {
        design();
    }

    finish(this: owned<Branch>): Answers {
        design();
    }
}
