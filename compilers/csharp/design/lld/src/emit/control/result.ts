import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "@platform/core";
import type { OperationId } from "@core/operations/operation";
import type { Block } from "@core/storage/block";
import { type SlotId } from "@core/storage/slot";
import type { Routine } from "../../tree/routine.js";
import type { Plan } from "../slots/plan.js";

export class ScalarExit implements ImplicitlyCopyable {
    readonly prepared: SlotId;
    readonly result: SlotId;
    readonly leave: OperationId;
    constructor(prepared: SlotId, result: SlotId, leave: OperationId) {
        design();
    }
}

export function scalarExit(plan: Plan, block: Block, index: uint32, end: uint32, row: Routine): ScalarExit | null {
    design();
}

export function finishArm(plan: Plan, exit: ScalarExit | null, row: mut<Routine>): void {
    design();
}
