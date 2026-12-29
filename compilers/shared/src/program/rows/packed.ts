import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Origin } from "../../core/storage/origin.js";
import type { PackedPlacement } from "../../core/storage/packed.js";
import type { PlaceId } from "../../core/storage/place.js";
import {
    type borrow,
    Error,
    type ImplicitlyCopyable,
    move,
    type mut,
    type owned,
    type uint32,
} from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";

// The place keeps the complete projection, including dynamic indices.
export class AddressDemand implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly place: PlaceId;
    readonly origin: Origin;
    readonly required: uint32;

    constructor(operation: OperationId, place: PlaceId, origin: Origin, required: uint32) {
        this.operation = operation;
        this.place = place;
        this.origin = origin;
        this.required = required;
    }
}

export class PackedStorage {
    private plans: List<PackedPlacement>;
    private known: PairIndex;
    private readonly absent: PackedPlacement | null;
    private demands: List<AddressDemand>;
    private byBody: PairIndex;
    private counts: Uint32Vector;
    private bodies: PairIndex;

    constructor() {
        this.known = new PairIndex();
        this.plans = createList<PackedPlacement>();
        this.absent = null;
        this.byBody = new PairIndex();
        this.demands = createList<AddressDemand>();
        this.counts = new Uint32Vector(0xffff_ffff);
        this.bodies = new PairIndex();
    }

    add(this: mut<PackedStorage>, plan: owned<PackedPlacement>): void {
        const prior = this.known.insert(plan.type.position, 0, rowCount(this.plans));
        if (prior === null) {
            appendRow(this.plans, move(plan));
        }
    }

    packed(type: TypeId): borrow<PackedPlacement | null, this> {
        const index = this.known.lookup(type.position, 0);
        if (index === null) {
            return this.absent;
        }
        return rowAt(this.plans, index);
    }

    record(this: mut<PackedStorage>, body: uint32, demand: AddressDemand): void {
        const next = this.counts.count();
        const index = this.bodies.insert(body, 0, next) ?? next;
        if (index === next) {
            this.counts.append(0);
        }
        const count = this.counts.at(index);
        this.byBody.insert(body, count, rowCount(this.demands));
        appendRow(this.demands, demand);
        this.counts.replace(index, count + 1);
    }

    addressCount(body: uint32): uint32 {
        const index = this.bodies.lookup(body, 0);
        return index === null ? 0 : this.counts.at(index);
    }

    address(body: uint32, index: uint32): AddressDemand {
        const row = this.byBody.lookup(body, index);
        if (row === null) {
            throw new Error("Unknown address demand");
        }
        return rowAt(this.demands, row);
    }
}
