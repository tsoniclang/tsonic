/** [lld]
 * Owns: building a record from its fields, and reading the fields of a source
 * Excludes: which fields a source gives
 */

import { design } from "../../design.js";
import { type Taken } from "../../core/storage/place.js";
import type { Construct } from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import type { Point } from "../../core/bodies/structure.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { RecordSource, type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Create one FieldGroup per spread. Bind the source once, including when
 * every field is replaced. Project its surviving fields in the chosen order.
 * Return the source acquisition point at the actual unpack or loan.
 */
export function takeFields(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    source: RecordSource,
    values: mut<List<Taken | null>>,
): Point {
    design();
}

/** [lld]
 * Name the receiver, record each individual installation at its actual
 * point, and complete only after all parts. Preserve the installed prefix.
 * Consume this literal's acquisitions in order, leaving any enclosing
 * literal intact. Replace its inputs with the proof result on the stack.
 */
export function buildRecord(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
    spreads: mut<List<Point>>,
    values: mut<List<Taken | null>>,
): Construct<Child> {
    design();
}
