/** [lld]
 * Owns: Test a prepared place and widen a value or read loan
 * Excludes: Selection of a source arm
 */

import { design } from "../../design.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Tested, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function converts(frame: Frame, from: TypeId, to: TypeId): boolean {
    design();
}

export function widen(
    frame: mut<Frame>,
    row: TypedExpression,
    from: TypeId,
    to: TypeId,
    value: Taken | null,
): Taken | null {
    design();
}

export function test(frame: mut<Frame>, subject: TypedExpression, check: Tested, place: PlaceId): Taken {
    design();
}

export function tested(frame: mut<Frame>, subject: TypedExpression, check: Tested, value: Taken | null): Taken | null {
    design();
}
