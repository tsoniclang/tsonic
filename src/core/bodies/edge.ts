import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";

// How control left an operation.
class EdgeWay implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: EdgeWay): boolean { return this.label === other.label; }
}

export type { EdgeWay };

export const wayCompleted = new EdgeWay("completed");
export const wayFailed = new EdgeWay("failed");
// While the body was suspended in this operation.
export const wayClosed = new EdgeWay("closed");
export const wayLeft = new EdgeWay("left");
// A release after the operation ended with an error.
export const wayReleased = new EdgeWay("released");
export const wayYes = new EdgeWay("yes");
export const wayNo = new EdgeWay("no");
// Into the block of an `Advance`.
export const wayEnded = new EdgeWay("ended");

export class Edge implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly way: EdgeWay;

    constructor(operation: OperationId, way: EdgeWay) {
        this.operation = operation;
        this.way = way;
    }

    same(other: Edge): boolean { return this.operation.same(other.operation) && this.way.same(other.way); }
}
