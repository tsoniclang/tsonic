import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { type Body, bodyRows, type BodyRows } from "./body.js";
import { type InputRun, partSlots, resultOf } from "./inputs.js";
import type { Operation, OperationId, OperationRow } from "../operations/operation.js";
import type { Parts } from "../operations/parts.js";
import { type Place, type PlaceId, type PlaceRoot, type Step, type Taken, TargetStep } from "../storage/place.js";
import { CaptureSlot, InputSlot, isTemporary, type Slot, type SlotId } from "../storage/slot.js";
import type { ModuleConstantId } from "../storage/key.js";
import { ClosureBuild, Widen } from "../operations/build.js";
import { Borrow, Copy, Move, Write } from "../operations/transfer.js";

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
    if (!is<Id<Slot>>(root) || place.steps.count === 0) {
        return null;
    }
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = rows.steps.at(rows.pool.at(place.steps, position));
        if (is<TargetStep>(step) !== (position === 0)) {
            return null;
        }
    }
    return root;
}

// The slot that an operation writes as a whole.
export function filled(rows: Body | BodyRows, operation: Operation): SlotId | null {
    const result = resultOf(operation);
    return result !== null || !is<Write>(operation) ? result : wholeSlot(rows, operation.place);
}

export interface FillSink {
    fill(this: mut<this>, slot: SlotId, by: OperationId, alias: boolean): void;
}

class Unique implements FillSink {
    sources: Uint32Vector;

    constructor(rows: BodyRows) {
        this.sources = zeros(rows.slots.count());
        for (let position: uint32 = 0; position < rows.slots.count(); position += 1) {
            if (is<InputSlot | CaptureSlot>(rows.slots.at(new Id<Slot>(position)).role)) {
                this.sources.replace(position, initial);
            }
        }
    }

    fill(this: mut<Unique>, slot: SlotId, by: OperationId, alias: boolean): void {
        const before = this.sources.at(slot.position);
        this.sources.replace(slot.position, before === 0 && !alias ? by.position + 1 : several);
    }
}

// Keep original parameters separate from later writes. A writable alias
// can supply a value for which there is no filling operation in this body.
export function visitFills<Sink extends FillSink>(rows: BodyRows, sink: mut<Sink>): void {
    for (let row: uint32 = 0; row < rows.operations.count(); row += 1) {
        const id = new Id<OperationRow>(row);
        const instruction: borrow<OperationRow> = rows.operations.at(id);
        const operation = instruction.operation;
        if (is<Parts>(operation)) {
            const slots = partSlots(rows, operation);
            for (let position: uint32 = 0; position < slots.count(); position += 1) {
                sink.fill(slots.at(position), id, false);
            }
            continue;
        }
        const lent = is<Borrow>(operation) && operation.access.mutable() ? wholeSlot(rows, operation.place) : null;
        if (lent !== null) {
            sink.fill(lent, id, true);
        }
        const slot = filled(rows, instruction.operation);
        if (slot !== null) {
            sink.fill(slot, id, false);
        }
    }
}

// The operation that fills each slot, if there is only one. For a temporary with a loan it says which place was lent, and where a
// loan for change begins: from there on somebody else can write the place.
export class Fillers {
    private readonly rows: borrow<BodyRows, body>;
    // One more than the only operation that fills each slot, `initial` for an unchanged input or capture, `several` for
    // a slot with another value, or zero.
    private unique: Unique;

    constructor(body: Body | BodyRows) {
        const rows = bodyRows(body);
        this.rows = rows;
        this.unique = new Unique(rows);
        visitFills(rows, this.unique);
    }

    original(slot: SlotId): boolean {
        return this.unique.sources.at(slot.position) === initial;
    }

    // The only operation that fills the slot. Null for an input, a capture and a slot that was lent for change: others fill it too.
    source(slot: SlotId): Id<OperationRow> | null {
        const source = this.unique.sources.at(slot.position);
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

    // The only loan that ever comes into the slot, also if a temporary has brought it there. Null if there is none, or if it is
    // not known.
    lent(slot: SlotId): Borrow | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.unique.sources.count(); step += 1) {
            const operation = this.only(at);
            if (is<Borrow>(operation)) {
                return operation;
            }
            const value = is<Write>(operation) ? operation.value : null;
            if (!is<Id<Slot>>(value) || !isTemporary(this.rows.slots.at(value))) {
                return null;
            }
            at = value;
        }
        return null;
    }

    // Whether the temporary only gets a loan for change that a `Borrow` makes. This loan waits for the operation that uses it.
    waitingLoan(slot: SlotId): Borrow | null {
        const loan = this.loan(slot);
        return loan !== null && loan.access.mutable() ? loan : null;
    }

    waits(slot: SlotId): boolean {
        return this.waitingLoan(slot) !== null;
    }

    // Finds the places that somebody else can change from this operation on, because a loan for change of them begins: a new one
    // that does not wait, one that the operation takes, and one that it writes through.
    begins(operation: Operation, inputs: InputRun, places: mut<IdList<Place>>): void {
        places.clear();
        if (is<Borrow>(operation) && operation.access.mutable() && !this.waits(operation.result)) {
            this.add(operation.place, places);
        }
        for (let position: uint32 = 0; position < inputs.count(); position += 1) {
            const input = inputs.at(position);
            const loan = input.taken ? this.waitingLoan(input.slot) : null;
            if (loan !== null) {
                this.add(loan.place, places);
            }
        }
        if (!is<Write>(operation)) {
            return;
        }
        const loan = behind(this.rows, operation.place);
        if (loan !== null && this.waits(loan)) {
            this.add(operation.place, places);
        }
    }

    // A waiting loan can be lent on. Then the place is the one that it refers to.
    private add(lent: PlaceId, places: mut<IdList<Place>>): void {
        let at = lent;
        for (let step: uint32 = 0; step < this.unique.sources.count(); step += 1) {
            const slot = behind(this.rows, at);
            const loan = slot === null ? null : this.waitingLoan(slot);
            if (loan === null) {
                break;
            }
            at = loan.place;
        }
        places.append(at);
    }
}

function fromPlace(rows: BodyRows, place: PlaceId): PlaceRoot | null {
    const row = rows.places.at(place);
    if (row.steps.count === 1) {
        return behind(rows, place);
    }
    if (row.steps.count !== 0) {
        return null;
    }
    return row.root;
}

// One transfer step. Both unique and multiple supplier queries use these same edges.
export function functionInput(rows: BodyRows, op: Operation): Taken | ModuleConstantId | null {
    if (is<Write>(op)) {
        return op.value;
    }
    if (is<Widen>(op)) {
        return op.value;
    }
    if (is<Borrow>(op)) {
        return fromPlace(rows, op.place);
    }
    if (is<Move>(op)) {
        return fromPlace(rows, op.place);
    }
    if (is<Copy>(op)) {
        return fromPlace(rows, op.place);
    }
    return null;
}

// Follow only whole values with a unique supplier. Leave constants and original slots for the caller to resolve.
export function functionOrigin(
    rows: BodyRows,
    fillers: Fillers,
    value: Taken,
): Taken | ModuleConstantId | OperationId | null {
    let at: Taken | ModuleConstantId | null = value;
    for (let step: uint32 = 0; at !== null && step <= rows.slots.count(); step += 1) {
        if (!is<Id<Slot>>(at)) {
            return at;
        }
        const source = fillers.source(at);
        if (source === null) {
            return fillers.original(at) ? at : null;
        }
        const op = rows.operations.at(source).operation;
        if (is<ClosureBuild>(op)) {
            return source;
        }
        at = functionInput(rows, op);
    }
    return null;
}
