/** [lld]
 * Owns: building a record from its fields, and reading the fields of a source
 * Excludes: which fields a source gives
 */

import { design } from "../../design.js";
import { type Taken } from "../../core/storage/place.js";
import type { BodyPool, Run } from "../../core/storage/run.js";
import type { Slot } from "../../core/storage/slot.js";
import type { Construct } from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import type { BindingRef, Point } from "../../core/bodies/structure.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { RecordSource, type ExpressionId, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Keep the exact storage and acquisition together across later fields, even on a path that cannot arrive. */
export class Spread implements ImplicitlyCopyable {
    /** [lld] Common source binding of the projected fields. */
    readonly binding: BindingRef;
    /** [lld] Event at which construction takes this one source. */
    readonly acquire: Point;
    /** [lld] Exact output run of the emitted Unpack, null when none was emitted. */
    readonly parts: Run<Slot, BodyPool> | null;

    constructor(binding: BindingRef, acquire: Point, parts: Run<Slot, BodyPool> | null) {
        design();
    }
}

/** [lld]
 * Create one FieldGroup per spread. Bind the source once, including when
 * every field is replaced. Project its surviving fields in the chosen order.
 * End each projection at the source field type. Widen that completed
 * child to its destination as for an explicit field, before the next one.
 * Return the source acquisition point at the actual unpack or loan.
 * Carry the complete output run before filtering replaced fields.
 */
export function takeFields(
    frame: mut<Frame>,
    rows: TypedRows,
    row: TypedExpression,
    source: RecordSource,
    values: mut<List<Taken | null>>,
): Spread {
    design();
}

/** [lld]
 * Evaluate all parts before assembly. At a single Complete point, write the fields
 * in order and complete the receiver. Link every participating child and initializer
 * to that point. The separate writes remain proof operations in field order.
 * No field belongs to the receiver if evaluation stops before assembly.
 * Consume this literal's acquisitions in order, leaving any enclosing
 * literal intact. Replace its inputs with the proof result on the stack.
 * Bind every slot of each spread's run in order as FieldGroup.parts.
 * A replaced part has storage and an end but no extra initializer.
 */
export function buildRecord(
    frame: mut<Frame>,
    rows: TypedRows,
    id: ExpressionId,
    spreads: mut<List<Spread>>,
    values: mut<List<Taken | null>>,
): Construct<Child> {
    design();
}
