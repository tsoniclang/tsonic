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
 * selected delivery. The operation that widens returns its result slot
 * and its Convert point together. Use that same point for the child of
 * a branch cast. A conversion must not manufacture a second read.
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

/** [lld]
 * The source type is the operand's type, including the projected field
 * of a spread whose source node denotes the whole record.
 * Widen a completed operand for its consumer. On an actual conversion
 * pass the same point to Occurrences.convert and the Widen operation.
 * This applies to receivers and arguments, constructed elements and
 * fields, declarations, stores, returns and offers. Preserve the point
 * before any loan of the converted result or following operand. A
 * missing input or unchanged representation creates no new phase.
 * A conversion internal to producing a value stays on its producer.
 */
export function widenInput(
    frame: mut<Frame>,
    row: TypedExpression,
    from: TypeId,
    to: TypeId,
    value: Taken | null,
): Taken | null {
    design();
}

/** [lld]
 * Convert a completed branch operand at its own use. When a Widen
 * is necessary, bind it to the Cast of that operand at Convert. Keep
 * the original access and support. A missing result has no conversion.
 */
export function widenArm(frame: mut<Frame>, row: TypedExpression, to: TypeId, value: Taken | null): Taken | null {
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
