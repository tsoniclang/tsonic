/** [lld]
 * Owns: The transfers of the storage calls, each at its one checked point
 * Excludes: Rules
 */

import { design } from "../../design.js";
import type { InstanceId } from "../../core/storage/key.js";
import { MachineTarget } from "../../core/operations/machine.js";
import { type Taken } from "../../core/storage/place.js";
import type { Invoked } from "../frame/invocation.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId, ResourceCall } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function resourceTarget(call: ResourceCall, clone: InstanceId | null): MachineTarget {
    design();
}

/** [lld]
 * Build a Call with the selected MachineTarget. Preserve permission, bounds,
 * operand types and fault policy, including the old and new length at a
 * shortening check before publication and any element ends. Read the
 * typed acknowledgement at that exact expression for the invocation
 * origin. No operation name or target policy can supply this fact.
 * For insertion pass the exact Check of the inclusive bound to invocation.
 * It runs after preparing the inputs and before they change hands.
 * Pass null if no such check was emitted.
 */
export function operate(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
    call: ResourceCall,
    values: mut<List<Taken | null>>,
): Invoked {
    design();
}
