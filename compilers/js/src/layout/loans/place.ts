import {
    MachineTarget,
    ReplaceValue,
    type MachineOp,
    ListAction,
    listLen,
    SliceAction,
    slicePartToChange,
} from "@core/operations/machine";
import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { Body } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import { Call } from "@core/operations/call";
import { resultOf } from "@core/bodies/inputs";
import { useTake, type Verified } from "@core/bodies/verified";
import { inputSlot } from "../model/input.js";
import type { Operation } from "@core/operations/operation";
import type { Place, PlaceId } from "@core/storage/place";
import { type Slot, type SlotId, SlotUse, temporarySlot } from "@core/storage/slot";
import { Borrow, Write } from "@core/operations/transfer";
import { wholeSlot } from "@core/bodies/fillers";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";

export function temporary(rows: Body, id: SlotId): boolean {
    const role = rows.slot(id).role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}

export function changesElements(operation: MachineOp): boolean {
    if (is<ListAction>(operation)) {
        return !listLen.same(operation.action);
    }
    return is<SliceAction>(operation) && slicePartToChange.same(operation.action);
}

// A built-in uses its mutable receiver here. It never passes the
// receiver address to a Tsonic callee. Keep the place, including its key.
function receiver(rows: Body, operation: Operation): SlotId | null {
    if (!is<Call>(operation)) {
        return null;
    }
    const target = operation.target;
    if (is<MachineTarget>(target)) {
        if (!is<ReplaceValue>(target.operation) && !changesElements(target.operation)) {
            return null;
        }
    } else {
        return null;
    }
    const loan = rows.taken(rows.at(operation.inputs, 0));
    if (!is<Id<Slot>>(loan)) {
        throw new Error("Expected a loan");
    }
    return loan;
}

// Only a whole-place replacement writes the root binding itself.
export function replacedBy(rows: Body, operation: Operation): SlotId | null {
    if (!is<Call>(operation)) {
        return null;
    }
    const target = operation.target;
    if (!is<MachineTarget>(target) || !is<ReplaceValue>(target.operation)) {
        return null;
    }
    return receiver(rows, operation);
}

// The loans of a body that no operation takes. Such a loan only names the place that was borrowed.
export class PlaceLoans {
    // One more than the borrowed place, or zero.
    private places: Uint32Vector;

    constructor(code: Verified) {
        const rows: borrow<Body> = code.body;
        const count = rows.slotCount();
        this.places = zeros(count);
        let writes = zeros(count);
        let taken = zeros(count);
        for (let id = code.nextReached(0); id !== null; id = code.nextReached(id.position + 1)) {
            const operation = rows.row(id).operation;
            const inputs = code.uses(id);
            const local = receiver(rows, operation);
            for (let input: uint32 = 0; input < inputs.count; input += 1) {
                const read = code.use(code.at(inputs, input));
                if (!read.action.same(useTake)) {
                    continue;
                }
                const slot = inputSlot(code, read);
                if (slot !== null && (local === null || !local.same(slot))) {
                    taken.replace(slot.position, 1);
                }
            }
            const result = resultOf(operation);
            if (result !== null) {
                add(writes, result);
            }
            if (is<Write>(operation)) {
                const root = wholeSlot(rows, operation.place);
                if (root !== null) {
                    add(writes, root);
                }
            } else if (is<Borrow>(operation) && operation.access.mutable()) {
                if (temporary(rows, operation.result)) {
                    this.places.replace(operation.result.position, operation.place.position + 1);
                }
                // Another loan is made from this one.
                passOn(rows, operation.place, taken);
            } else if (is<ClosureBuild>(operation)) {
                for (let capture: uint32 = 0; capture < operation.captures.count; capture += 1) {
                    passOn(rows, rows.capture(rows.at(operation.captures, capture)).source, taken);
                }
            }
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) {
            if (writes.at(slot) !== 1 || taken.at(slot) !== 0) {
                this.places.replace(slot, 0);
            }
        }
    }

    // The place that the loan in the slot names, or null if the slot is something else.
    at(slot: SlotId): PlaceId | null {
        const place = this.places.at(slot.position);
        return place === 0 ? null : new Id<Place>(place - 1);
    }
}

function add(writes: mut<Uint32Vector>, slot: SlotId): void {
    const count = writes.at(slot.position) + 1;
    writes.replace(slot.position, count);
}

function passOn(rows: Body, id: PlaceId, taken: mut<Uint32Vector>): void {
    const root = rows.place(id).root;
    if (is<Id<Slot>>(root)) {
        taken.replace(root.position, 1);
    }
}
