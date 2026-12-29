/** [lld]
 * Owns: The call that creates an `Error`
 * Excludes: `throw`
 */

import { design } from "../../design.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Taken } from "../../core/storage/place.js";
import type { mut } from "../../platform/core.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function createError(
    frame: mut<Frame>,
    row: TypedExpression,
    source: Taken | null,
    native: boolean,
): SlotId | null {
    design();
}
