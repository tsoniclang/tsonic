import { Id } from "@base/identity/id";
import { type Uint32Vector, zeros } from "@base/identity/uint32-vector";
import type { BodyRows } from "@core/bodies/body";
import { ClosureBuild } from "@core/operations/build";
import { BuiltInTarget, Call } from "@core/operations/call";
import { Inputs, resultOf } from "@core/bodies/inputs";
import type { Operation, OperationRow } from "@core/operations/operation";
import type { Place, PlaceId } from "@core/storage/place";
import { type Slot, type SlotId, SlotUse, temporarySlot } from "@core/storage/slot";
import { Borrow, Write } from "@core/operations/transfer";
import { wholeSlot } from "../model/place.js";
import { Error, is, move, type mut, type uint32 } from "@platform/core";

export function temporary(rows: BodyRows, id: SlotId): boolean {
    const role = rows.slots.at(id).role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}

// The loan of the place whose whole value the call replaces, or null. The call writes the place itself and takes no loan.
export function replacedBy(rows: BodyRows, operation: Operation): SlotId | null {
    if (!is<Call>(operation)) return null;
    const target = operation.target;
    if (!is<BuiltInTarget>(target) || !target.operation.replaces()) return null;
    const loan = rows.taken.at(rows.pool.at(operation.inputs, 0));
    if (!is<Id<Slot>>(loan)) throw new Error("Expected a loan");
    return loan;
}

// The loans of a body that no operation takes. Such a loan only names the place that was borrowed.
export class PlaceLoans {
    // One more than the borrowed place, or zero.
    private places: Uint32Vector;
    // How often an operation gives the slot another value as a whole.
    private readonly writes: Uint32Vector;

    constructor(rows: BodyRows) {
        const count = rows.slots.count();
        this.places = zeros(count);
        let writes = zeros(count);
        let taken = zeros(count);
        let inputs = new Inputs();
        const allOperations = rows.operations.count();
        for (let position: uint32 = 0; position < allOperations; position += 1) {
            const operation = rows.operations.at(new Id<OperationRow>(position)).operation;
            inputs.read(rows, operation);
            const replaced = replacedBy(rows, operation);
            for (let input: uint32 = 0; input < inputs.count(); input += 1) {
                const read = inputs.at(input);
                if (read.taken && (replaced === null || !replaced.same(read.slot))) taken.replace(read.slot.position, 1);
            }
            const result = resultOf(operation);
            if (result !== null) add(writes, result);
            if (is<Write>(operation)) {
                const root = wholeSlot(rows.places.at(operation.place));
                if (root !== null) add(writes, root);
            } else if (is<Borrow>(operation) && operation.access.mutable()) {
                if (temporary(rows, operation.result)) this.places.replace(operation.result.position, operation.place.position + 1);
                // Another loan is made from this one.
                passOn(rows, operation.place, taken);
            } else if (is<ClosureBuild>(operation)) {
                for (let capture: uint32 = 0; capture < operation.captures.count; capture += 1) {
                    passOn(rows, rows.captures.at(rows.pool.at(operation.captures, capture)).source, taken);
                }
            }
        }
        for (let slot: uint32 = 0; slot < count; slot += 1) if (writes.at(slot) !== 1 || taken.at(slot) !== 0) this.places.replace(slot, 0);
        this.writes = move(writes);
    }

    written(slot: SlotId): boolean { return this.writes.at(slot.position) !== 0; }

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

function passOn(rows: BodyRows, id: PlaceId, taken: mut<Uint32Vector>): void {
    const root = rows.places.at(id).root;
    if (is<Id<Slot>>(root)) taken.replace(root.position, 1);
}
