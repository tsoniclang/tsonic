/** [lld]
 * Owns: `Edge { operation, way }`
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";

class EdgeWay implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: EdgeWay): boolean {
        design();
    }
}

export type { EdgeWay };

export const wayCompleted = new EdgeWay("completed");
export const wayFailed = new EdgeWay("failed");
export const wayClosed = new EdgeWay("closed");
export const wayLeft = new EdgeWay("left");
export const wayYes = new EdgeWay("yes");
export const wayNo = new EdgeWay("no");
export const wayEnded = new EdgeWay("ended");

export class Edge implements ImplicitlyCopyable {
    readonly operation: OperationId;
    readonly way: EdgeWay;

    constructor(operation: OperationId, way: EdgeWay) {
        design();
    }

    same(other: Edge): boolean {
        design();
    }
}
