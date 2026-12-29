/** [lld]
 * Owns: Which slot a return gives to the caller, and what stored the results that wait
 * Excludes: When a result is released
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import { ReturnExit } from "../../core/operations/control.js";
import { type Edge } from "../../core/bodies/edge.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";

export function returnOf(body: Body, id: OperationId): ReturnExit | null {
    design();
}

export function givenBy(body: Body, edge: Edge): SlotId | null {
    design();
}

export class Returns {
    constructor(body: Body) {
        design();
    }

    lose(this: mut<Returns>, operation: OperationId): void {
        design();
    }
    loses(operation: OperationId): boolean {
        design();
    }

    wait(this: mut<Returns>, slot: SlotId, source: OperationId): void {
        design();
    }

    of(slot: SlotId): OperationId | null {
        design();
    }
}
