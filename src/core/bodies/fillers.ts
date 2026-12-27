import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { type Body, bodyRows, type BodyRows } from "./body.js";
import { type InputRun, partSlots, resultOf } from "./inputs.js";
import type { Operation, OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { type Place, type PlaceId, type Step, TargetStep } from "../storage/place.js";
import { CaptureSlot, InputSlot, isTemporary, type Slot, type SlotId } from "../storage/slot.js";
import { roleImplicitCopy } from "../storage/origin.js";
import { Widen } from "../operations/build.js";
import { Borrow, Copy, Write } from "../operations/transfer.js";

const initial: uint32 = 0xffff_fffe;
const several: uint32 = 0xffff_ffff;

// The slot, if the place is the whole of it.
export function wholeSlot(body: Body | BodyRows, id: PlaceId): SlotId | null {
    const rows = bodyRows(body);
    const place = rows.places.at(id);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
}

// The slot of the loan, if the place is what this loan refers to or a part of it.
export function behind(body: Body | BodyRows, id: PlaceId): SlotId | null {
    const rows = bodyRows(body);
    const place = rows.places.at(id);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count === 0) return null;
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = rows.steps.at(rows.pool.at(place.steps, position));
        if (is<TargetStep>(step) !== (position === 0)) return null;
    }
    return root;
}

// The slot that an operation writes as a whole.
export function filled(rows: Body | BodyRows, operation: Operation): SlotId | null {
    const result = resultOf(operation);
    return result !== null || !is<Write>(operation) ? result : wholeSlot(rows, operation.place);
}

// The operation that fills each slot, if there is only one. For a temporary with a loan it says which place was lent, and where a
// loan for change begins: from there on somebody else can write the place.
export class Fillers {
    private readonly rows: borrow<BodyRows, body>;
    // One more than the only operation that fills each slot, `initial` for an unchanged input or capture, `several` for
    // a slot with another value, or zero.
    private sources: Uint32Vector;

    constructor(body: Body | BodyRows) {
        const rows = bodyRows(body);
        this.rows = rows;
        this.sources = zeros(rows.slots.count());
        for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
            if (is<InputSlot | CaptureSlot>(rows.slots.at(new Id<Slot>(position)).role)) this.sources.replace(position, initial);
        }
        for (let row: uint32 = 0; row < rows.operations.count(); row += 1) this.read(new Id<OperationRow>(row));
    }

    private read(this: mut<Fillers>, id: Id<OperationRow>): void {
        const operation = this.rows.operations.at(id).operation;
        if (is<Parts>(operation)) {
            const slots = partSlots(this.rows, operation);
            for (let position: uint32 = 0; position < slots.count(); position += 1) this.fill(slots.at(position), id);
            return;
        }
        const lent = is<Borrow>(operation) && operation.access.mutable() ? wholeSlot(this.rows, operation.place) : null;
        if (lent !== null) this.sources.replace(lent.position, several);
        const slot = filled(this.rows, operation);
        if (slot !== null) this.fill(slot, id);
    }

    private fill(this: mut<Fillers>, slot: SlotId, by: Id<OperationRow>): void {
        const before = this.sources.at(slot.position);
        this.sources.replace(slot.position, before === 0 ? by.position + 1 : several);
    }

    original(slot: SlotId): boolean { return this.sources.at(slot.position) === initial; }

    // The only operation that fills the slot. Null for an input, a capture and a slot that was lent for change: others fill it too.
    source(slot: SlotId): Id<OperationRow> | null {
        const source = this.sources.at(slot.position);
        return source === 0 || source >= initial ? null : new Id<OperationRow>(source - 1);
    }

    only(slot: SlotId): Operation | null {
        const source = this.source(slot);
        return source === null ? null : this.rows.operations.at(source).operation;
    }

    // The loan in the temporary, if only this `Borrow` fills it.
    loan(slot: SlotId): Borrow | null {
        const operation = isTemporary(this.rows.slots.at(slot)) ? this.only(slot) : null;
        return is<Borrow>(operation) ? operation : null;
    }

    // The slot of the copy that a call gets a loan of, also as an arm of a union. Null if the input is something else.
    inputCopy(input: SlotId): SlotId | null {
        const loan = this.loan(input);
        let slot = loan === null ? null : wholeSlot(this.rows, loan.place);
        while (slot !== null) {
            if (this.rows.slots.at(slot).name !== null) return null;
            const source = this.source(slot);
            if (source === null) return null;
            const row = this.rows.operations.at(source);
            const operation = row.operation;
            if (is<Copy>(operation)) return row.origin.role.same(roleImplicitCopy) ? slot : null;
            const value = is<Widen>(operation) ? operation.value : null;
            slot = is<Id<Slot>>(value) ? value : null;
        }
        return null;
    }

    // The only loan that ever comes into the slot, also if a temporary has brought it there. Null if there is none, or if it is
    // not known.
    lent(slot: SlotId): Borrow | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.sources.count(); step += 1) {
            const operation = this.only(at);
            if (is<Borrow>(operation)) return operation;
            const value = is<Write>(operation) ? operation.value : null;
            if (!is<Id<Slot>>(value) || !isTemporary(this.rows.slots.at(value))) return null;
            at = value;
        }
        return null;
    }

    // Whether the temporary only gets a loan for change that a `Borrow` makes. This loan waits for the operation that uses it.
    waits(slot: SlotId): boolean {
        const loan = this.loan(slot);
        return loan !== null && loan.access.mutable();
    }

    // Finds the places that somebody else can change from this operation on, because a loan for change of them begins: a new one
    // that does not wait, one that the operation takes, and one that it writes through.
    begins(operation: Operation, inputs: InputRun, places: mut<IdList<Place>>): void {
        places.clear();
        if (is<Borrow>(operation) && operation.access.mutable() && !this.waits(operation.result)) this.add(operation.place, places);
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            const input = inputs.at(position);
            const loan = input.taken ? this.loan(input.slot) : null;
            if (loan !== null && loan.access.mutable()) this.add(loan.place, places);
        }
        if (!is<Write>(operation)) return;
        const loan = behind(this.rows, operation.place);
        if (loan !== null && this.waits(loan)) this.add(operation.place, places);
    }

    // A waiting loan can be lent on. Then the place is the one that it refers to.
    private add(lent: PlaceId, places: mut<IdList<Place>>): void {
        let at = lent;
        for (let step: uint32 = 0; step < this.sources.count(); step += 1) {
            const slot = behind(this.rows, at);
            const loan = slot === null ? null : this.loan(slot);
            if (loan === null || !loan.access.mutable()) break;
            at = loan.place;
        }
        places.append(at);
    }
}
