/** [lld]
 * Owns: Array and list construction, counts, index snapshots, checks and element steps
 * Excludes: Proof of bounds
 */

import type { ConstantId } from "../../core/storage/constant.js";
import { design } from "../../design.js";
import { type PlaceId, type Taken } from "../../core/storage/place.js";
import type { Construct, ConstructionPart, Fill as ZeroFill } from "../../core/bodies/expressions.js";
import type { Child } from "../../core/bodies/links.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import {
    type ArrayValue,
    type Element,
    type ExpressionId,
    type ListSource,
    type ListValue,
    type TypedExpression,
} from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function unsigned(frame: mut<Frame>, n: uint32): ConstantId {
    design();
}

export function extentOf(frame: mut<Frame>, term: TypeId): ConstantId {
    design();
}

export function lengthOf(frame: mut<Frame>, node: NodeId, place: PlaceId, bound: TypeId): Taken {
    design();
}

/** [lld]
 * Consume the ordered values and leave the proof result on the value stack.
 * Attach each child once. All initializers and their handoffs share the
 * completion of ArrayBuild and Construct. ArrayFill has no operand or child.
 */
export function buildArray(
    frame: mut<Frame>,
    row: TypedExpression,
    array: ArrayValue,
    values: mut<List<Taken | null>>,
): Construct<Child> | ZeroFill {
    design();
}

export function leading(rows: TypedRows, list: ListValue): uint32 {
    design();
}

/** [lld]
 * For a spread written with a whole list, remove only the implicit
 * read-only full-range adapter made by typing. Return its sole list
 * operand. Leave every explicit range, bound and transfer in place.
 */
export function spreadInput(frame: Frame, rows: TypedRows, row: TypedExpression, source: ListSource): ExpressionId {
    design();
}

export class Fill implements ImplicitlyCopyable {
    constructor(id: ExpressionId, part: ExpressionId | null, count: uint32) {
        design();
    }

    /** [lld] True only for the first installation of the leading elements. */
    initial(): boolean {
        design();
    }

    /** [lld]
     * All initial elements install together at the Enter of ArrayBuild before
     * evaluating the first range. Each later append has its own installation.
     * Require an evaluated operand and return the actual list receiver.
     * Append a variable spread once as AppendRange, retaining its remaining
     * individual element count and the exact install point. Record whole for
     * an unchanged list input, independently of its access and any permission
     * to grow in place. Keep a written slice as a range.
     */
    apply(
        frame: mut<Frame>,
        rows: TypedRows,
        values: mut<List<Taken | null>>,
        parts: mut<List<ConstructionPart<Child>>>,
    ): SlotId {
        design();
    }
}

export class Snapshot implements ImplicitlyCopyable {
    readonly id: ExpressionId;
    readonly element: Element;

    constructor(id: ExpressionId, element: Element, hold: SlotId | null, place: PlaceId | null) {
        design();
    }

    /** [lld] Retain the single checked selector for this access across later inputs.
     * Put the proof of an already known bound before the element access, just as
     * a runtime check precedes that access.
     */
    save(frame: mut<Frame>, rows: TypedRows, value: Taken): void {
        design();
    }
}
