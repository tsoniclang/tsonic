import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { ClosureBuild } from "../../core/operations/build.js";
import { Call, EvaluationTarget } from "../../core/operations/call.js";
import type { ConstantId } from "../../core/storage/constant.js";
import { behind, type Fillers, wholeSlot } from "../../core/bodies/fillers.js";
import { ElementStep, EntryStep, PayloadStep, type PlaceId, type Step, type Taken, TargetStep } from "../../core/storage/place.js";
import { CaptureSlot, isLoop, Slot, type SlotId, SlotUse, temporarySlot } from "../../core/storage/slot.js";
import { Borrow, Copy, Move, Write } from "../../core/operations/transfer.js";
import { type borrow, is, move, type uint32 } from "../../platform/core.js";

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

// The slot with the index or the cursor of the step. Null if there is none.
function indexOf(step: Step): SlotId | null {
    if (is<EntryStep>(step)) return step.entry;
    const index = is<ElementStep>(step) ? step.index : null;
    return is<Id<Slot>>(index) ? index : null;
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

    // Whether the loan in this slot stays while the body waits: it is that of a loop over what the body owns, or goes through one.
    // Such a source stays in the frame, and a change of it breaks the loan as always.
    lasts(slot: SlotId): boolean { return this.leads(slot, false); }

    // Whether only an index that is no constant is in the way of that.
    movable(slot: SlotId): boolean { return !this.lasts(slot) && this.leads(slot, true); }

    // `any` permits every index on the way.
    private leads(slot: SlotId, any: boolean): boolean {
        let at = slot;
        let loop = false;
        for (let step: uint32 = 0; step < this.rows.slots.count(); step += 1) {
            const row: Slot = this.rows.slots.at(at);
            if (row.content.owned()) return loop && !is<CaptureSlot>(row.role);
            const loan = this.fillers.lent(at);
            if (loan === null || loan.access.mutable() || !this.fixed(loan.place, any)) return false;
            const root = this.rows.places.at(loan.place).root;
            if (!is<Id<Slot>>(root)) return false;
            loop = isLoop(row);
            at = root;
        }
        return false;
    }

    // Whether the place is the same one until its loan ends: no other loan and nothing shared is on the way, and only a loop
    // changes an index.
    private fixed(id: PlaceId, any: boolean): boolean {
        const steps = this.rows.places.at(id).steps;
        for (let position: uint32 = 0; position < steps.count; position += 1) {
            const step: Step = this.rows.steps.at(this.rows.pool.at(steps, position));
            if (is<PayloadStep>(step) || (is<TargetStep>(step) && position !== 0)) return false;
            const index = any ? null : indexOf(step);
            if (index !== null && !isLoop(this.rows.slots.at(index))) return false;
        }
        return true;
    }

    // The slots that the loan in this slot is made of: the one that its place begins at, and each index on the way.
    parts(slot: SlotId): IdList<Slot> {
        let found = new IdList<Slot>();
        const loan = this.fillers.lent(slot);
        if (loan === null) return move(found);
        const place = this.rows.places.at(loan.place);
        const root = place.root;
        if (is<Id<Slot>>(root)) found.append(root);
        for (let position: uint32 = 0; position < place.steps.count; position += 1) {
            const index = indexOf(this.rows.steps.at(this.rows.pool.at(place.steps, position)));
            if (index !== null) found.append(index);
        }
        return move(found);
    }
}
