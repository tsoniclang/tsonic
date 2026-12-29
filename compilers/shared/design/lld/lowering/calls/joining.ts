/** [lld]
 * Owns: One `Join` from all parts of nested ones
 * Excludes: Which values are parts
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function partsOf(rows: TypedRows, whole: ExpressionId): IdList<TypedExpression> {
    design();
}

/** [lld] Retain the ordered interpolation operands even when one proof join suffices. */
export function join(
    frame: mut<Frame>,
    rows: TypedRows,
    whole: ExpressionId,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}
