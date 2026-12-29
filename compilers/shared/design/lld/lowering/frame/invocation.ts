/** [lld]
 * Owns: shared argument handoff and invocation points for ordinary and implicit calls
 * Excludes: selecting the target and evaluating child expressions
 */

import { design } from "../../design.js";
import type { Call as CallExpression } from "../../core/bodies/expressions.js";
import type { Point } from "../../core/bodies/structure.js";
import type { Target } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import type { ImplicitlyCopyable, mut, uint32 } from "../../platform/core.js";
import type { Child } from "../../core/bodies/links.js";
import type { Taken } from "../../core/storage/place.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Frame } from "./frame.js";

/** [lld]
 * Return the actual call and its optional proof slot together. The evaluator
 * completes delivery in the same occurrence before it hands the result on.
 */
export class Invoked implements ImplicitlyCopyable {
    /** [lld] Absent on a void or nonreturning path. */
    readonly result: SlotId | null;
    /** [lld] The same target that the proof operation invokes. */
    readonly target: Target;
    /** [lld] The actual pre-handoff check when present. Pass it through CallPoints. */
    readonly bounds: Point | null;
    /** [lld] The exact point at which the prepared inputs change hands. */
    readonly handoff: Point;
    /** [lld] The invocation after handoff. */
    readonly invoke: Point;

    constructor(result: SlotId | null, target: Target, handoff: Point, invoke: Point, bounds: Point | null) {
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
    bounds: Point | null,
): Invoked {
    design();
}

/** [lld]
 * Invoke a selected one-input routine on the already evaluated argument.
 * Give the call the same handoff and invocation as a written call. Keep
 * its occurrence when a nonreturning argument prevents the operation.
 */
export function unary(
    frame: mut<Frame>,
    origin: Origin,
    target: Target,
    result: SlotId | null,
    input: Taken | null,
): Invoked {
    design();
}
