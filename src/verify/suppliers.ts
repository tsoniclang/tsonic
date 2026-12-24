import { Id } from "../base/id.js";
import { type Uint32Vector, zeros } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { ClosureBuild } from "../core/build.js";
import type { ConstantId } from "../core/constant.js";
import { partSlots } from "../core/inputs.js";
import type { OperationRow } from "../core/operation.js";
import type { Parts } from "../core/parts.js";
import { type PlaceId, type Step, type Taken, TargetStep } from "../core/place.js";
import { CaptureSlot, InputSlot, type Slot, type SlotId, SlotUse, temporarySlot } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { filled } from "./scopes.js";
import { Call, EvaluationTarget } from "../core/call.js";

const several: uint32 = 0xffff_ffff;

// The slot, if the place is the whole of it.
export function wholeSlot(body: Body, id: PlaceId): SlotId | null {
    const place = body.rows.places.at(id);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
}

// The slot in which the place lies. Null if the place is behind a loan, or if it is a constant.
function holder(body: Body, id: PlaceId): SlotId | null {
    const place = body.rows.places.at(id);
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = body.rows.steps.at(body.rows.pool.at(place.steps, position));
        if (is<TargetStep>(step)) return null;
    }
    const root = place.root;
    return is<Id<Slot>>(root) ? root : null;
}

// The slot of the loan, if the place is what this loan refers to or a part of it.
function behind(body: Body, id: PlaceId): SlotId | null {
    const place = body.rows.places.at(id);
    const root = place.root;
    if (!is<Id<Slot>>(root) || place.steps.count === 0) return null;
    for (let position: uint32 = 0; position < place.steps.count; position += 1) {
        const step: Step = body.rows.steps.at(body.rows.pool.at(place.steps, position));
        if (is<TargetStep>(step) !== (position === 0)) return null;
    }
    return root;
}

// The slot of the loan, if the place is the whole of what this loan refers to.
function target(body: Body, id: PlaceId): SlotId | null {
    return body.rows.places.at(id).steps.count === 1 ? behind(body, id) : null;
}

// What a slot with a function is known to hold. Nothing is known about an input or a capture, because the caller has put a
// value there, about a slot that gets a value more than once, and about one that was lent for change.
export class Suppliers {
    private readonly body: borrow<Body, body>;
    // One more than the only operation that fills each slot, `several` for a slot with another value, or zero.
    private sources: Uint32Vector;

    constructor(body: Body) {
        this.body = body;
        this.sources = zeros(body.rows.slots.count());
        for (let position: uint32 = 0; position < body.rows.slots.count(); position += 1) {
            if (is<InputSlot | CaptureSlot>(body.rows.slots.at(new Id<Slot>(position)).role)) this.sources.replace(position, several);
        }
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) this.read(new Id<OperationRow>(row));
    }

    private read(this: mut<Suppliers>, id: Id<OperationRow>): void {
        const operation = this.body.rows.operations.at(id).operation;
        if (is<Parts>(operation)) {
            const slots = partSlots(this.body.rows, operation);
            for (let position: uint32 = 0; position < slots.count(); position += 1) this.fill(slots.at(position), id);
            return;
        }
        const lent = is<Borrow>(operation) && operation.access.mutable() ? wholeSlot(this.body, operation.place) : null;
        if (lent !== null) this.sources.replace(lent.position, several);
        const slot = filled(this.body, id);
        if (slot !== null) this.fill(slot, id);
    }

    private fill(this: mut<Suppliers>, slot: SlotId, by: Id<OperationRow>): void {
        const before = this.sources.at(slot.position);
        this.sources.replace(slot.position, before === 0 ? by.position + 1 : several);
    }

    // The closure, the constant or the function of a `code` in the slot, or in the slot that a loan in it refers to. Null if it is
    // not known.
    of(slot: SlotId): ClosureBuild | ConstantId | EvaluationTarget | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.sources.count(); step += 1) {
            const source = this.sources.at(at.position);
            if (source === 0 || source === several) return null;
            const operation = this.body.rows.operations.at(new Id<OperationRow>(source - 1)).operation;
            if (is<ClosureBuild>(operation)) return operation;
            if (is<Call>(operation) && is<EvaluationTarget>(operation.target)) return operation.target;
            let next: Taken | null = null;
            if (is<Write>(operation)) next = operation.value;
            else if (is<Copy>(operation)) next = wholeSlot(this.body, operation.place);
            else if (is<Move>(operation)) next = wholeSlot(this.body, operation.place);
            else if (is<Borrow>(operation)) next = wholeSlot(this.body, operation.place) ?? target(this.body, operation.place);
            if (next === null) return null;
            if (!is<Id<Slot>>(next)) return next;
            at = next;
        }
        return null;
    }

    // Whether the slot only gets a loan for change that a `Borrow` makes. This loan waits for the operation that uses it.
    waits(slot: SlotId): boolean {
        const source = this.sources.at(slot.position);
        if (source === 0 || source === several) return false;
        const operation = this.body.rows.operations.at(new Id<OperationRow>(source - 1)).operation;
        return is<Borrow>(operation) && operation.access.mutable();
    }

    // The owned slot without a name that the loan in this slot refers to. Null if it is something else, or not known.
    temporary(slot: SlotId): SlotId | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.sources.count(); step += 1) {
            const row: Slot = this.body.rows.slots.at(at);
            const role = row.role;
            if (!is<SlotUse>(role) || !role.same(temporarySlot) || row.name !== null) return null;
            if (row.content.owned()) return at;
            const source = this.sources.at(at.position);
            if (source === 0 || source === several) return null;
            const operation = this.body.rows.operations.at(new Id<OperationRow>(source - 1)).operation;
            if (!is<Borrow>(operation)) return null;
            const next = holder(this.body, operation.place) ?? behind(this.body, operation.place);
            if (next === null) return null;
            at = next;
        }
        return null;
    }
}
