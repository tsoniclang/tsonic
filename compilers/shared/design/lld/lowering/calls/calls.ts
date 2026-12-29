/** [lld]
 * Owns: Ordered preparation and handoff to the selected instance, also the target and inputs of a call through a value
 * Excludes: Name lookup, choice of the function type
 */

import { design } from "../../design.js";
import { EvaluationTarget } from "../../core/operations/call.js";
import type { Taken } from "../../core/storage/place.js";
import { Run, type BodyPool } from "../../core/storage/run.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type DirectCall, type TypedExpression, type ValueCall } from "../../typing/rows/expressions.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";

export function argumentsOf(
    frame: mut<Frame>,
    count: uint32,
    values: mut<List<Taken | null>>,
): Run<Taken, BodyPool> | null {
    design();
}

export function required(frame: mut<Frame>, row: TypedExpression, target: EvaluationTarget): SlotId | null {
    design();
}

export function invoke(
    frame: mut<Frame>,
    row: TypedExpression,
    call: DirectCall,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}

export function directed(
    frame: mut<Frame>,
    row: TypedExpression,
    call: DirectCall,
    run: Run<Taken, BodyPool>,
): SlotId | null {
    design();
}

export function invokeValue(
    frame: mut<Frame>,
    row: TypedExpression,
    type: TypeId,
    call: ValueCall,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}
