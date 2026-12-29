/** [lld]
 * Owns: Which temporaries hold no loan in one arm of a choice, and whether two views have an arm in common
 * Excludes: The state of owners
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import { Test } from "../../core/operations/compute.js";
import { type Fillers } from "../../core/bodies/fillers.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type Slot, type SlotId } from "../../core/storage/slot.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Evidence } from "./evidence.js";

export function without(
    body: Body,
    evidence: Evidence,
    fillers: Fillers,
    choice: OperationId,
    taken: boolean,
): SlotId | null {
    design();
}

export function meet(evidence: Evidence, first: TypeId, second: TypeId): boolean {
    design();
}

export function relays(slot: Slot): boolean {
    design();
}

export function named(body: Body, test: Test, arm: TypeId): boolean {
    design();
}
