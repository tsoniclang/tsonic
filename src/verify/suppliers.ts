import { Id } from "../base/id.js";
import { Uint32Vector } from "../base/uint32-vector.js";
import type { Body } from "../core/body.js";
import { ClosureBuild } from "../core/build.js";
import type { ConstantId } from "../core/constant.js";
import type { OperationRow } from "../core/operation.js";
import type { PlaceId, Taken } from "../core/place.js";
import type { Slot, SlotId } from "../core/slot.js";
import { Borrow, Copy, Move, Write } from "../core/transfer.js";
import { type borrow, is, type mut, type uint32 } from "../platform/core.js";
import { filled } from "./scopes.js";

const several: uint32 = 0xffff_ffff;

// The slot, if the place is the whole of it.
export function wholeSlot(body: Body, id: PlaceId): SlotId | null {
    const place = body.rows.places.at(id);
    const root = place.root;
    return is<Id<Slot>>(root) && place.steps.count === 0 ? root : null;
}

// What a slot with a function is known to hold. Nothing is known about an input, about a slot that several operations fill,
// and about one that was lent for change.
export class Suppliers {
    private readonly body: borrow<Body, body>;
    // One more than the operation that fills each slot, `several`, or zero.
    private sources: Uint32Vector;

    constructor(body: Body) {
        this.body = body;
        this.sources = new Uint32Vector(body.rows.slots.count());
        for (let slot: uint32 = 0; slot < body.rows.slots.count(); slot += 1) this.sources.append(0);
        for (let row: uint32 = 0; row < body.rows.operations.count(); row += 1) {
            const id = new Id<OperationRow>(row);
            const operation = body.rows.operations.at(id).operation;
            const lent = is<Borrow>(operation) && operation.access.mutable() ? wholeSlot(body, operation.place) : null;
            if (lent !== null) this.sources.replace(lent.position, several);
            const slot = filled(body, id);
            if (slot === null) continue;
            const before = this.sources.at(slot.position);
            this.sources.replace(slot.position, before === 0 ? row + 1 : several);
        }
    }

    // The closure or the constant in the slot. Null if it is not known.
    of(slot: SlotId): ClosureBuild | ConstantId | null {
        let at = slot;
        for (let step: uint32 = 0; step < this.sources.count(); step += 1) {
            const source = this.sources.at(at.position);
            if (source === 0 || source === several) return null;
            const operation = this.body.rows.operations.at(new Id<OperationRow>(source - 1)).operation;
            if (is<ClosureBuild>(operation)) return operation;
            let next: Taken | null = null;
            if (is<Write>(operation)) next = operation.value;
            else if (is<Copy>(operation)) next = wholeSlot(this.body, operation.place);
            else if (is<Move>(operation)) next = wholeSlot(this.body, operation.place);
            if (next === null) return null;
            if (!is<Id<Slot>>(next)) return next;
            at = next;
        }
        return null;
    }
}
