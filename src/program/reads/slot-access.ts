import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { BodyRows } from "../../core/bodies/body.js";
import { Not, Test } from "../../core/operations/compute.js";
import { Inputs, resultOf, partSlots } from "../../core/bodies/inputs.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Parts } from "../../core/operations/parts.js";
import { type PlaceId, selector } from "../../core/storage/place.js";
import { type Continuation, type LivePlace, Release, type ReleaseStep } from "../../core/bodies/release.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { Borrow, Write } from "../../core/operations/transfer.js";
import type { Facts } from "../../core/bodies/verified.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { mutablePassing } from "../../types/rows/type-rows.js";

// The slots of which the body makes a loan for change: somebody else can change them.
export function lentSlots(body: BodyRows): Uint32Vector {
    let result = zeros(body.slots.count());
    const allOperations = body.operations.count();
    for (let row: uint32 = 0; row < allOperations; row += 1) {
        const operation = body.operations.at(new Id<OperationRow>(row)).operation;
        if (!is<Borrow>(operation) || !operation.access.same(mutablePassing)) continue;
        const root = body.places.at(operation.place).root;
        if (is<Id<Slot>>(root)) result.replace(root.position, 1);
    }
    return move(result);
}

// One number for each slot of a body.
export class SlotNumbers {
    private values: Uint32Vector;

    constructor(count: uint32) { this.values = zeros(count); }

    at(slot: SlotId): uint32 { return this.values.at(slot.position); }
    set(this: mut<SlotNumbers>, slot: SlotId, value: uint32): void { this.values.replace(slot.position, value); }
    add(this: mut<SlotNumbers>, slot: SlotId): void {
        const value = this.at(slot) + 1;
        this.set(slot, value);
    }
}

// The slot that the operation fills if it has no effect and cannot fail: a test, its opposite, and a loan for reading.
function silent(operation: Operation): SlotId | null {
    if (is<Test>(operation)) return operation.result;
    if (is<Not>(operation)) return operation.result;
    return is<Borrow>(operation) && !operation.access.mutable() ? operation.result : null;
}

// How often each slot is written and read, and which slots something outside the operations refers to.
export class SlotAccess {
    writes: SlotNumbers;
    reads: SlotNumbers;
    // A release, a suspension or a finalizer needs the slot.
    kept: SlotNumbers;
    // One for each operation that computes what nobody uses. A backend writes nothing for it.
    private spared: Uint32Vector;

    constructor(count: uint32) {
        this.spared = zeros(0);
        this.writes = new SlotNumbers(count);
        this.reads = new SlotNumbers(count);
        this.kept = new SlotNumbers(count);
    }

    private keep(this: mut<SlotAccess>, body: BodyRows, place: PlaceId): void {
        const row = body.places.at(place);
        const root = row.root;
        if (is<Id<Slot>>(root)) this.kept.set(root, 1);
        for (let position: uint32 = 0; position < row.steps.count; position += 1) {
            const step = body.steps.at(body.pool.at(row.steps, position));
            const part = selector(step);
            if (part !== null) this.kept.set(part, 1);
        }
    }

    private fill(this: mut<SlotAccess>, slots: IdList<Slot>): void {
        for (let position: uint32 = 0; position < slots.count(); position += 1) this.writes.add(slots.at(position));
    }

    operations(this: mut<SlotAccess>, body: BodyRows): void {
        let inputs = new Inputs();
        const allOperations = body.operations.count();
        for (let row: uint32 = 0; row < allOperations; row += 1) {
            const operation = body.operations.at(new Id<OperationRow>(row)).operation;
            inputs.read(body, operation);
            for (let position: uint32 = 0; position < inputs.count(); position += 1) this.reads.add(inputs.at(position).slot);
            const result = resultOf(operation);
            if (result !== null) this.writes.add(result);
            if (is<Parts>(operation)) this.fill(partSlots(body, operation));
            if (is<Write>(operation)) {
                const place = body.places.at(operation.place);
                const root = place.root;
                if (is<Id<Slot>>(root) && place.steps.count === 0) this.writes.add(root);
            }
        }
    }

    facts(this: mut<SlotAccess>, body: BodyRows, facts: Facts): void {
        for (let row: uint32 = 0; row < facts.releases.count(); row += 1) {
            const step = facts.releases.at(new Id<ReleaseStep>(row));
            if (!is<Release>(step) || step.plain) continue;
            this.keep(body, step.place);
        }
        for (let row: uint32 = 0; row < facts.live.count(); row += 1) this.keep(body, facts.live.at(new Id<LivePlace>(row)).place);
        for (let row: uint32 = 0; row < facts.continuations.count(); row += 1) {
            const value = facts.continuations.at(new Id<Continuation>(row)).value;
            if (value !== null) this.kept.set(value, 1);
        }
    }

    // After both of the others. What only such an operation reads is not read at all. An operation is numbered before those
    // that read its result.
    spare(this: mut<SlotAccess>, body: BodyRows): void {
        const allOperations = body.operations.count();
        let inputs = new Inputs();
        this.spared = zeros(allOperations);
        for (let row = allOperations; row > 0; row -= 1) {
            const operation = body.operations.at(new Id<OperationRow>(row - 1)).operation;
            const result = silent(operation);
            if (result === null || this.reads.at(result) !== 0 || this.kept.at(result) !== 0) continue;
            this.spared.replace(row - 1, 1);
            inputs.read(body, operation);
            for (let position: uint32 = 0; position < inputs.count(); position += 1) {
                const slot = inputs.at(position).slot;
                const left = this.reads.at(slot) - 1;
                this.reads.set(slot, left);
            }
        }
    }

    spares(id: OperationId): boolean { return this.spared.at(id.position) !== 0; }
}
