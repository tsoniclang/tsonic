import { IdList } from "../../base/identity/list.js";
import { Id } from "../../base/identity/id.js";
import { type Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body, BodyRows } from "../../core/bodies/body.js";
import { wholeSlot } from "../../core/bodies/fillers.js";
import { type Action, type LivePlace, RunEnd, type Frame } from "../../core/bodies/release.js";
import { type Subject, type Use, usePut, type Verified } from "../../core/bodies/verified.js";
import { Not, Test } from "../../core/operations/compute.js";
import type { Operation, OperationId, OperationRow } from "../../core/operations/operation.js";
import { Borrow } from "../../core/operations/transfer.js";
import { type Place, type PlaceId, selector } from "../../core/storage/place.js";
import type { Slot, SlotId } from "../../core/storage/slot.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";

export function lentSlots(body: BodyRows): Uint32Vector {
    let result = zeros(body.slots.count());
    // Aliasing is a property of the storage chosen for the whole body.
    const allOperations = body.operations.count();
    for (let row: uint32 = 0; row < allOperations; row += 1) {
        const op = body.operations.at(new Id<OperationRow>(row)).operation;
        if (!is<Borrow>(op) || !op.access.mutable()) {
            continue;
        }
        const root = body.places.at(op.place).root;
        if (is<Id<Slot>>(root)) {
            result.replace(root.position, 1);
        }
    }
    return move(result);
}

export class SlotNumbers {
    private values: Uint32Vector;

    constructor(count: uint32) {
        this.values = zeros(count);
    }
    at(slot: SlotId): uint32 {
        return this.values.at(slot.position);
    }
    set(this: mut<SlotNumbers>, slot: SlotId, value: uint32): void {
        this.values.replace(slot.position, value);
    }
    add(this: mut<SlotNumbers>, slot: SlotId): void {
        const value = this.at(slot) + 1;
        this.set(slot, value);
    }
}

export function whole(body: Body, subject: Subject): SlotId | null {
    if (is<Id<Slot>>(subject)) {
        return subject;
    }
    return is<Id<Place>>(subject) ? wholeSlot(body, subject) : null;
}

export function base(body: Body, subject: Subject): SlotId | null {
    if (!is<Id<Place>>(subject)) {
        return is<Id<Slot>>(subject) ? subject : null;
    }
    const root = body.place(subject).root;
    return is<Id<Slot>>(root) ? root : null;
}

function silent(op: Operation): SlotId | null {
    if (is<Test>(op)) {
        return op.result;
    }
    if (is<Not>(op)) {
        return op.result;
    }
    return is<Borrow>(op) && !op.access.mutable() ? op.result : null;
}

// Count ordered occurrences. An indexed path contributes its selectors separately.
// End actions and suspension are independent of the syntactic operand count.
export class SlotAccess {
    reads: SlotNumbers;
    order: SlotNumbers;
    writes: SlotNumbers;
    kept: SlotNumbers;
    // Original sole observer, encoded with zero for none or more than one.
    private observers: SlotNumbers;
    private spared: Uint32Vector;

    constructor(code: Verified) {
        const n = code.body.rows.slots.count();
        this.reads = new SlotNumbers(n);
        this.order = new SlotNumbers(n);
        this.writes = new SlotNumbers(n);
        this.kept = new SlotNumbers(n);
        this.observers = new SlotNumbers(n);
        this.spared = zeros(code.body.rows.operations.count());
        for (let i: uint32 = 0; i < code.useCount(); i += 1) {
            const use = code.use(new Id<Use>(i));
            const root = base(code.body, use.subject);
            if (root === null) {
                continue;
            }
            const site = use.site;
            if (is<Id<Action>>(site)) {
                const work = code.action(site).work;
                if (!is<RunEnd>(work) || !code.release(work.step).plain) {
                    this.kept.set(root, 1);
                }
            } else if (use.action.same(usePut)) {
                if (whole(code.body, use.subject) !== null) {
                    this.writes.add(root);
                } else {
                    this.kept.set(root, 1);
                }
            } else {
                this.observers.set(root, this.reads.at(root) === 0 ? site.position + 1 : 0);
                this.reads.add(root);
                // Only a sole read asks for its order. Each erased occurrence
                // cancels its own contribution irrespective of arena order.
                const orders = this.order.at(root) ^ use.order;
                this.order.set(root, orders);
            }
        }
        this.frames(code);
        this.prune(code);
    }

    private keep(this: mut<SlotAccess>, body: Body, id: PlaceId): void {
        const place = body.place(id);
        const root = place.root;
        if (is<Id<Slot>>(root)) {
            this.kept.set(root, 1);
        }
        for (let i: uint32 = 0; i < place.steps.count; i += 1) {
            const index = selector(body.rows.steps.at(body.rows.pool.at(place.steps, i)));
            if (index !== null) {
                this.kept.set(index, 1);
            }
        }
    }

    private frames(this: mut<SlotAccess>, code: Verified): void {
        for (let i: uint32 = 0; i < code.frameRowCount(); i += 1) {
            const frame = code.frameRow(new Id<Frame>(i));
            const outstanding = frame.outstanding;
            const ready = frame.ready;
            if (outstanding !== null) {
                this.kept.set(outstanding, 1);
            }
            if (ready !== null) {
                this.kept.set(ready, 1);
            }
        }
        for (let i: uint32 = 0; i < code.livePlaceCount(); i += 1) {
            const live = code.livePlace(new Id<LivePlace>(i));
            this.keep(code.body, live.place);
            for (let j: uint32 = 0; j < live.indices.count; j += 1) {
                this.kept.set(code.at(live.indices, j), 1);
            }
        }
    }

    private prune(this: mut<SlotAccess>, code: Verified): void {
        let producers = new SlotNumbers(code.body.rows.slots.count());
        let pending = new IdList<OperationRow>();
        for (let i: uint32 = 0; i < this.spared.count(); i += 1) {
            const id = new Id<OperationRow>(i);
            const result = silent(code.body.row(id).operation);
            if (result === null || this.kept.at(result) !== 0 || code.fails(id)) {
                continue;
            }
            if (this.reads.at(result) === 0) {
                pending.append(id);
            } else if (this.writes.at(result) === 1) {
                producers.set(result, i + 1);
            }
        }
        while (pending.count() !== 0) {
            const id = pending.pop();
            this.spared.replace(id.position, 1);
            const uses = code.uses(id);
            for (let j: uint32 = 0; j < uses.count; j += 1) {
                const use = code.use(code.at(uses, j));
                if (use.action.same(usePut)) {
                    continue;
                }
                const root = base(code.body, use.subject);
                if (root === null) {
                    continue;
                }
                const left = this.reads.at(root) - 1;
                this.reads.set(root, left);
                const orders = this.order.at(root) ^ use.order;
                this.order.set(root, orders);
                const producer = producers.at(root);
                if (left === 0 && producer !== 0) {
                    pending.append(new Id<OperationRow>(producer - 1));
                }
            }
        }
    }

    observer(slot: SlotId): OperationId | null {
        const position = this.observers.at(slot);
        if (position === 0 || !this.sole(slot) || this.writes.at(slot) !== 1) {
            return null;
        }
        return new Id<OperationRow>(position - 1);
    }

    sole(slot: SlotId): boolean {
        return this.reads.at(slot) === 1 && this.kept.at(slot) === 0;
    }
    spares(id: OperationId): boolean {
        return this.spared.at(id.position) !== 0;
    }
}
