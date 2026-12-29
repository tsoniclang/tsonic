/** [lld]
 * Owns: Single evaluation and conditional result of coalescing
 * Excludes: Type inference
 */

import { design } from "../../design.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import type { ArmResult, Fork } from "../values/conditions.js";
import type { Frame } from "../frame/frame.js";

export function retained(
    rows: TypedRows,
    subject: ExpressionId,
    yes: ExpressionId,
    access: PassingMode,
): PassingMode | null {
    design();
}

/** [lld]
 * Refer to the retained left observation of Coalesce. Only the absent
 * outcome evaluates the fallback. Keep the original support in either case.
 * Name a transfer acquiring the present payload at its own point on
 * Coalesce.acquire. Reusing the observed value without an acquisition
 * leaves this field null. A statement tests the left operand and has
 * no use of the implicit present payload. End that arm without an
 * acquisition or a result. A delivered payload names its installation
 * even when it needs no acquisition. Keep a widening arm explicit with its own
 * operand points. Neither form repeats evaluation of the left operand.
 */
export function presentArm(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    fork: Fork,
    values: mut<List<Taken | null>>,
): ArmResult | null {
    design();
}

export function takePresent(frame: mut<Frame>, row: TypedExpression, place: PlaceId, stored: TypeId): Taken | null {
    design();
}
