/** [lld]
 * Owns: Selected computation to core
 * Excludes: Choosing a domain
 */

import { design } from "../../design.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import { type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function unary(frame: mut<Frame>, row: TypedExpression, value: Taken | null): SlotId | null {
    design();
}

export function binary(
    frame: mut<Frame>,
    row: TypedExpression,
    left: Taken | null,
    right: Taken | null,
): SlotId | null {
    design();
}
