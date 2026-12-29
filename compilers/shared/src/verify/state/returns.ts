import { Id } from "../../base/identity/id.js";
import { Uint32Vector, zeros } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import { Leave, ReturnExit } from "../../core/operations/control.js";
import { type Edge, wayLeft } from "../../core/bodies/edge.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { is, type mut } from "../../platform/core.js";

// The exit of the operation, if it is a return.
export function returnOf(body: Body, id: OperationId): ReturnExit | null {
    const operation = body.rows.operations.at(id).operation;
    if (!is<Leave>(operation)) {
        return null;
    }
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

    lose(this: mut<Returns>, operation: OperationId): void {
        this.losses.replace(operation.position, 1);
    }
    loses(operation: OperationId): boolean {
        return this.losses.at(operation.position) !== 0;
    }

    wait(this: mut<Returns>, slot: SlotId, source: OperationId): void {
        this.sources.replace(slot.position, source.position + 1);
    }

    of(slot: SlotId): OperationId | null {
        const source = this.sources.at(slot.position);
        return source === 0 ? null : new Id<OperationRow>(source - 1);
    }
}
