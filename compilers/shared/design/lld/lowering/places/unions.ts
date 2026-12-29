/** [lld]
 * Owns: Test a prepared place and widen a value or read loan
 * Excludes: Selection of a source arm
 */

import type { Point } from "../../core/bodies/structure.js";
import { design } from "../../design.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Tested, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function converts(frame: Frame, from: TypeId, to: TypeId): boolean {
    design();
}

/** [lld]
 * Give the conversion a separate phase from its operand and retain the
 * selected delivery. A conversion must not manufacture a second read.
 */
export function widen(
    frame: mut<Frame>,
    row: TypedExpression,
    from: TypeId,
    to: TypeId,
    value: Taken | null,
): Taken | null {
    design();
}

/** [lld] Keep the selected type set and the observed subject of this type test. */
export function test(
    frame: mut<Frame>,
    subject: TypedExpression,
    check: Tested,
    place: PlaceId,
    observation: Point,
): Taken {
    design();
}

export function tested(frame: mut<Frame>, subject: TypedExpression, check: Tested, value: Taken | null): Taken | null {
    design();
}
