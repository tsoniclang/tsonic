/** [lld]
 * Owns: The transfers of the storage calls, each at its one checked point
 * Excludes: Rules
 */

import { design } from "../../design.js";
import type { InstanceId } from "../../core/storage/key.js";
import { MachineTarget } from "../../core/operations/machine.js";
import { type Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { ResourceCall, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function resourceTarget(call: ResourceCall, clone: InstanceId | null): MachineTarget {
    design();
}

/** [lld]
 * Build a Call with the selected MachineTarget. Preserve permission, bounds,
 * operand types and fault policy, including the old and new length at a
 * shortening check before publication and any element ends.
 */
export function operate(
    frame: mut<Frame>,
    row: TypedExpression,
    call: ResourceCall,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}
