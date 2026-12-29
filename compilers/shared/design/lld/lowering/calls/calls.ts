/** [lld]
 * Owns: Ordered preparation and handoff to the selected instance, also the target and inputs of a call through a value
 * Excludes: Name lookup, choice of the function type
 */

import { design } from "../../design.js";
import type { Child } from "../../core/bodies/links.js";
import type { Call as CallExpression } from "../../core/bodies/expressions.js";
import type { Origin } from "../../core/storage/origin.js";
import type { Point } from "../../core/bodies/structure.js";
import { EvaluationTarget, type Target } from "../../core/operations/call.js";
import type { Taken } from "../../core/storage/place.js";
import { Run, type BodyPool } from "../../core/storage/run.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type DirectCall, type TypedExpression, type ValueCall } from "../../typing/rows/expressions.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Return the actual call and its optional proof slot together. The evaluator
 * completes delivery in the same occurrence before it hands the result on.
 */
export class Invoked implements ImplicitlyCopyable {
    /** [lld] Absent on a void or nonreturning path. */
    readonly result: SlotId | null;
    /** [lld] The same target that the proof operation invokes. */
    readonly target: Target;
    /** [lld] The exact point at which the prepared inputs change hands. */
    readonly handoff: Point;
    /** [lld] The invocation after handoff. */
    readonly invoke: Point;

    constructor(result: SlotId | null, target: Target, handoff: Point, invoke: Point) {
        design();
    }

    /** [lld] Attach a value callee first, then a receiver if present, then the remaining inputs. */
    expression(frame: mut<Frame>, count: uint32, receiver: boolean): CallExpression<Child, Target> {
        design();
    }
}

/** [lld]
 * Reserve the handoff and invocation once for an ordinary or implicit call.
 * A nonreturning input leaves no proof call but keeps the written selection.
 */
export function invocation(
    frame: mut<Frame>,
    origin: Origin,
    target: Target,
    result: SlotId | null,
    inputs: Run<Taken, BodyPool> | null,
): Invoked {
    design();
}

/** [lld]
 * Keep each argument child in source order, with its access, conversion and
 * acquisition before the next input. A typed rest construction is one final
 * input, including its conversion, or the existing direct spread view.
 */
export function argumentsOf(
    frame: mut<Frame>,
    count: uint32,
    values: mut<List<Taken | null>>,
): Run<Taken, BodyPool> | null {
    design();
}

/** [lld]
 * Record an evaluation request as an ordinary call until closure selects
 * its result. Retain only the constant when no other evaluation survives.
 */
export function required(frame: mut<Frame>, row: TypedExpression, target: EvaluationTarget): Invoked {
    design();
}

/** [lld] Keep the receiver separate from ordered inputs of the selected direct call. */
export function invoke(
    frame: mut<Frame>,
    row: TypedExpression,
    call: DirectCall,
    values: mut<List<Taken | null>>,
): Invoked {
    design();
}

/** [lld]
 * Give handoff and invocation distinct points on the same Call. The caller
 * owns the prepared prefix until handoff, including on failed acquisition.
 */
export function directed(
    frame: mut<Frame>,
    row: TypedExpression,
    call: DirectCall,
    run: Run<Taken, BodyPool>,
): Invoked {
    design();
}

/** [lld] Evaluate the callee child before any receiver and arguments. Link its actual target. */
export function invokeValue(
    frame: mut<Frame>,
    row: TypedExpression,
    type: TypeId,
    call: ValueCall,
    values: mut<List<Taken | null>>,
): Invoked {
    design();
}
