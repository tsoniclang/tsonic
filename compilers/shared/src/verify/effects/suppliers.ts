import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { Call, EvaluationTarget } from "../../core/operations/call.js";
import type { Constant, ConstantId } from "../../core/storage/constant.js";
import { behind, type Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { ElementStep, type PlaceId, type Step, type Taken, TargetStep } from "../../core/storage/place.js";
import { CaptureSlot, Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, move, type uint32 } from "../../platform/core.js";

// The slot in which the place lies. Null if the place is behind a loan, or if it is a constant.
function holder(rows: BodyRows, id: PlaceId): SlotId | null {
    const place = rows.places.at(id);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = rows.steps.at(rows.pool.at(place.steps, position));
        if (is<TargetStep>(step)) {
            return null;
        }
    }
    const root = place.root;
    return is<Id<Slot>>(root) ? root : null;
}

// The slot of the loan, if the place is the whole of what this loan refers to.
function target(rows: BodyRows, id: PlaceId): SlotId | null {
    return rows.places.at(id).steps.count === 1 ? behind(rows, id) : null;
}

// The slot with the index or the cursor of the step. Null if there is none.
function indexOf(step: Step): SlotId | null {
    const index = is<ElementStep>(step) ? step.index : null;
    return is<Id<Slot>>(index) ? index : null;
}

// Follow a unique whole-value supply. Every step consumes a distinct slot
// or repeats an earlier one, in which case a cycle supplies no value.
// Fillers counts the incoming value of each input and capture as a write.
function source(rows: BodyRows, fillers: Fillers, slot: SlotId): ClosureBuild | ConstantId | Call | null {
    let at = slot;
    for (let step: uint32 = 0; step < rows.slots.count(); step += 1) {
        const operation = fillers.only(at);
        if (operation === null) {
            return null;
        }
        if (is<ClosureBuild | Call>(operation)) {
            return operation;
        }
        let next: Taken | null = null;
        if (is<Write>(operation)) {
            next = operation.value;
        } else if (is<Copy>(operation)) {
            next = wholeSlot(rows, operation.place);
        } else if (is<Move>(operation)) {
            next = wholeSlot(rows, operation.place);
        } else if (is<Borrow>(operation)) {
            next = wholeSlot(rows, operation.place) ?? target(rows, operation.place);
        }
        if (next === null) {
            return null;
        }
        if (is<Id<Constant>>(next)) {
            return next;
        }
        at = next;
    }
    return null;
}

// A request or await asks about the producer, not the callable value
// eventually delivered by its call.
export function producer(rows: BodyRows, fillers: Fillers, slot: SlotId): Call | null {
    const value = source(rows, fillers, slot);
    return is<Call>(value) ? value : null;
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
        const value = source(this.rows, this.fillers, slot);
        if (!is<Call>(value)) {
            return value;
        }
        const target = value.target;
        return is<EvaluationTarget>(target) ? target : null;
    }

    // A candidate backing only. The crossing proof still requires every
    // incoming grant, a stable identity and exclusion through the last use.
    backing(slot: SlotId): SlotId | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.rows.slots.count(); step += 1) {
            const row: Slot = this.rows.slots.at(at);
            if (row.content.owned()) {
                return is<CaptureSlot>(row.role) ? null : at;
            }
            const loan = this.fillers.lent(at);
            if (loan === null) {
                return null;
            }
            const next = holder(this.rows, loan.place) ?? behind(this.rows, loan.place);
            if (next === null) {
                return null;
            }
            at = next;
        }
        return null;
    }

    // The slots that the loan in this slot is made of: the one that its place begins at, and each index on the way.
    parts(slot: SlotId): IdList<Slot> {
        let found = new IdList<Slot>();
        const loan = this.fillers.lent(slot);
        if (loan === null) {
            return move(found);
        }
        const place = this.rows.places.at(loan.place);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            found.append(root);
        }
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = indexOf(this.rows.steps.at(this.rows.pool.at(place.steps, position)));
            if (index !== null) {
                found.append(index);
            }
        }
        return move(found);
    }
}
