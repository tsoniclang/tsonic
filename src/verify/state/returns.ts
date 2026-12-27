import { PairIndex } from "../../base/identity/pair-index.js";
import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Leave, ReturnExit } from "../../core/operations/control.js";
import { type Edge, wayLeft } from "../../core/bodies/edge.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { Error, type uint32, is, type mut } from "../../platform/core.js";

// The exit of the operation, if it is a return.
export function returnOf(body: Body, id: OperationId): ReturnExit | null {
    const operation = body.rows.operations.at(id).operation;
    if (!is<Leave>(operation)) return null;
    const exit = operation.exit;
    return is<ReturnExit>(exit) ? exit : null;
}

// The slot that the caller gets on this edge.
export function givenBy(body: Body, edge: Edge): SlotId | null {
    const exit = edge.way.same(wayLeft) ? returnOf(body, edge.operation) : null;
    return exit === null ? null : exit.value;
}

// For each result slot the operation that the value which waits in it came from.
export class Returns {
    private sources: Uint32Vector;
    // For each return whether an error of a release can lose its result inside of the body.
    private losses: Uint32Vector;

    constructor(body: Body) {
        this.sources = zeros(body.rows.slots.count());
        this.losses = zeros(body.rows.operations.count());
    }

    lose(this: mut<Returns>, operation: OperationId): void { this.losses.replace(operation.position, 1); }
    loses(operation: OperationId): boolean { return this.losses.at(operation.position) !== 0; }

    wait(this: mut<Returns>, slot: SlotId, source: OperationId): void { this.sources.replace(slot.position, source.position + 1); }

    of(slot: SlotId): OperationId | null {
        const source = this.sources.at(slot.position);
        return source === 0 ? null : new Id<OperationRow>(source - 1);
    }
}

// The same return can be pending at independent finalizer entries. A
// replacement consumes only the matching payload and can lose it once.
export class Dispositions {
    private sources: PairIndex;
    private ends: PairIndex;

    constructor() {
        this.sources = new PairIndex();
        this.ends = new PairIndex();
    }

    save(this: mut<Dispositions>, caller: uint32, slot: SlotId, source: OperationId): void {
        const before = this.sources.insert(caller, slot.position, source.position);
        if (before !== null && before !== source.position) throw new Error("A pending payload changed source");
    }

    consume(this: mut<Dispositions>, caller: uint32, slot: SlotId, lost: boolean): boolean {
        if (this.sources.lookup(caller, slot.position) === null) throw new Error("Unmatched return disposition");
        return this.ends.insert(caller, slot.position, lost ? 1 : 0) === null;
    }

    lost(caller: uint32, slot: SlotId): boolean {
        const outcome = this.ends.lookup(caller, slot.position);
        if (outcome === null) throw new Error("Unsettled return disposition");
        return outcome === 1;
    }
}
