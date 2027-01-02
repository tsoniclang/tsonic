import type { Cast, Scalar } from "@core/bodies/expressions";
import type { Calculation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
/** [lld]
 * A proven total indirect call with a wider result consumes that result once. Do not match it again after discharging the failure.
 * A selected total indirect convention discharges a potential failed call natively. Keep the completed edge and its cleanup at the event. A joined fallible convention still follows the checked failure path.
 * A joined calculation with a real failed departure uses the checked operation even without a fixed fault kind. Retain the checked exclusion when no failure can arise.
 * Owns: The value of an expression at its published event, and the exits its last operation takes.
 * Keep both arms when the lazy right expression needs the payload bound by its left test.
 * A short circuit containing a binding chain must retain the branch that gives the binding its scope.
 * Excludes: Choosing the ways or evaluating operands.
 */

import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Point } from "@core/bodies/structure";
import type { Source } from "../frame/source.js";

/** [lld] Preserve evaluation before the named change or normal join. Stage once only when work follows. */
export function afterValue(frame: mut<Frame>, page: Source, value: ExpressionId, at: Point | null): ExpressionId {
    design();
}

/** [lld] Consume failed and replacement at their own phases. An effective content end writes the invocation once and completes with unit. */
export function checkedValue(
    frame: mut<Frame>,
    page: Source,
    at: Point,
    value: ExpressionId,
    unit: boolean,
): ExpressionId | null {
    design();
}

/** [lld] A part of a construction never arrives. Keep its effect and hand over a value that is never reached. */
export function neverBuilt(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The arm of a short circuit whose answer is known, with the installation that belongs to it. */
export function decisiveArm(frame: mut<Frame>, page: Source, value: boolean, install: Point | null): ExpressionId {
    design();
}

/** [lld] Two references to one object of the program. */
export function sameObject(frame: mut<Frame>, left: ExpressionId, right: ExpressionId): ExpressionId {
    design();
}

/** [lld] A bare decisive truth authorizes the lazy native operator. The right operand retains all of its work in situ. Keep an explicit branch when the skipped side acts. */
export function shortCircuit(
    frame: mut<Frame>,
    test: ExpressionId,
    yes: ExpressionId,
    no: ExpressionId,
    decisive: boolean,
): ExpressionId {
    design();
}

/** [lld] Apply the selected conversion, delivery or widening to the evaluated operand. */
export function castResult(
    frame: mut<Frame>,
    page: Source,
    use: Use,
    node: Cast<Use>,
    value: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] Use the same numeric rule as the declaration bound, consuming failure at the computation. */
export function calculation(
    frame: mut<Frame>,
    page: Source,
    node: Calculation,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId | null {
    design();
}

/** [lld] Apply the closed operation to the evaluated operands with its selected failure edge. */
export function scalarResult(
    frame: mut<Frame>,
    page: Source,
    node: Scalar<Use>,
    left: ExpressionId,
    right: ExpressionId | null,
): ExpressionId | null {
    design();
}

/** [lld] Borrow the associated referent of a stored owner for comparison. Preserve a read input directly. */
export function readOperand(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Only a read of the corresponding base may use the original referent. */
export function readProjection(page: Source, use: Use, node: Cast<Use>): boolean {
    design();
}

/** [lld] Advance observation and handoff in order. A saved module constant retains its address. */
export function observeComparison(frame: mut<Frame>, page: Source, use: Use, value: ExpressionId): ExpressionId {
    design();
}
