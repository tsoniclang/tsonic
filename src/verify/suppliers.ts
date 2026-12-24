import { Id } from "../base/id.js";
import type { BodyRows } from "../core/body.js";
import { ClosureBuild } from "../core/build.js";
import { Call, EvaluationTarget } from "../core/call.js";
import type { ConstantId } from "../core/constant.js";
import { behind, type Fillers, wholeSlot } from "../core/fillers.js";
import { type PlaceId, type Step, type Taken, TargetStep } from "../core/place.js";
import { Slot, type SlotId, SlotUse, temporarySlot } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { type borrow, is, type uint32 } from "../platform/core.js";

// The slot in which the place lies. Null if the place is behind a loan, or if it is a constant.
function holder(rows: BodyRows, id: PlaceId): SlotId | null {
    const place = rows.places.at(id);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = rows.steps.at(rows.pool.at(place.steps, position));
        if (is<TargetStep>(step)) return null;
    }
    const root = place.root;
    return is<Id<Slot>>(root) ? root : null;
}

// The slot of the loan, if the place is the whole of what this loan refers to.
function target(rows: BodyRows, id: PlaceId): SlotId | null {
    return rows.places.at(id).steps.count === 1 ? behind(rows, id) : null;
}

// What a slot with a function is known to hold. Nothing is known about an input or a capture, because the caller has put a
// value there, about a slot that gets a value more than once, and about one that was lent for change.
export class Suppliers {
    private readonly rows: borrow<BodyRows, rows>;
    readonly fillers: borrow<Fillers, fillers>;

    constructor(rows: BodyRows, fillers: Fillers) {
        this.rows = rows;
        this.fillers = fillers;
    }

    // The closure, the constant or the function of a `code` in the slot, or in the slot that a loan in it refers to. Null if it is
    // not known.
    of(slot: SlotId): ClosureBuild | ConstantId | EvaluationTarget | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.rows.slots.count(); step += 1) {
            const operation = this.fillers.only(at);
            if (operation === null) return null;
            if (is<ClosureBuild>(operation)) return operation;
            if (is<Call>(operation) && is<EvaluationTarget>(operation.target)) return operation.target;
            let next: Taken | null = null;
            if (is<Write>(operation)) next = operation.value;
            else if (is<Copy>(operation)) next = wholeSlot(this.rows, operation.place);
            else if (is<Move>(operation)) next = wholeSlot(this.rows, operation.place);
            else if (is<Borrow>(operation)) next = wholeSlot(this.rows, operation.place) ?? target(this.rows, operation.place);
            if (next === null) return null;
            if (!is<Id<Slot>>(next)) return next;
            at = next;
        }
        return null;
    }

    // The owned slot without a name that the loan in this slot refers to. Null if it is something else, or not known.
    temporary(slot: SlotId): SlotId | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.rows.slots.count(); step += 1) {
            const row: Slot = this.rows.slots.at(at);
            const role = row.role;
            if (!is<SlotUse>(role) || !role.same(temporarySlot) || row.name !== null) return null;
            if (row.content.owned()) return at;
            const operation = this.fillers.only(at);
            if (operation === null) return null;
            if (!is<Borrow>(operation)) return null;
            const next = holder(this.rows, operation.place) ?? behind(this.rows, operation.place);
            if (next === null) return null;
            at = next;
        }
        return null;
    }
}
