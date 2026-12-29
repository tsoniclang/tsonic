/** [lld]
 * Owns: building a record from its fields, and reading the fields of a source
 * Excludes: which fields a source gives
 */

import { design } from "../../design.js";
import { type Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { RecordSource, type RecordValue, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Create one FieldGroup per spread. Bind the source once, including when
 * every field is replaced. Project its surviving fields in the chosen order.
 */
export function takeFields(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    source: RecordSource,
    values: mut<List<Taken | null>>,
): void {
    design();
}

/** [lld]
 * Name the receiver, record each individual installation at its actual
 * point, and complete only after all parts. Preserve the installed prefix.
 */
export function buildRecord(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    literal: RecordValue,
    values: mut<List<Taken | null>>,
): SlotId | null {
    design();
}
