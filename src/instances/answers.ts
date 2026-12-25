import type { SlotId } from "../core/storage/slot.js";
import { Fork, Paths } from "../flow/paths.js";
import type { Region } from "../flow/regions.js";
import { move, type mut, type owned, type uint32 } from "../platform/core.js";
import type { TypeRow } from "../types/rows/type-rows.js";

export type States = Paths<Region, TypeRow>;
export type Answers = Fork<Region, TypeRow>;

// The last truth value that was computed, with what holds for each of its answers. That is right as long as no entry has
// changed since then.
export class Answer {
    slot: SlotId;
    answers: Answers;
    readonly seen: uint32;

    constructor(slot: SlotId, answers: owned<Answers>, seen: uint32) {
        this.slot = slot;
        this.answers = move(answers);
        this.seen = seen;
    }
}

// An open choice between two blocks.
export class Branch {
    readonly test: Answers;
    after: States;
    // The value that every side so far has ended with, and what holds for each of its answers.
    slot: SlotId | null;
    answers: Answers;
    sides: uint32;

    constructor(test: owned<Answers>) {
        this.after = new Paths<Region, TypeRow>(test.yes.mark);
        this.answers = new Fork<Region, TypeRow>(test.yes.mark);
        this.test = move(test);
        this.slot = null;
        this.sides = 0;
    }

    // One more side has ended with this value.
    meet(this: mut<Branch>, slot: SlotId | null): boolean {
        const known = this.slot;
        const same = this.sides === 0 || (slot !== null && known !== null && slot.same(known));
        this.slot = same ? slot : null;
        this.sides += 1;
        return this.slot !== null;
    }

    finish(this: owned<Branch>): Answers {
        const empty = new Fork<Region, TypeRow>(0);
        const answers = move(this.answers);
        this.answers = move(empty);
        return move(answers);
    }
}
