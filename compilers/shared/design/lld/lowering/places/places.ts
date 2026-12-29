/** [lld]
 * Owns: One evaluation of a root, field positions and steps through a loan
 * Excludes: Access checks
 */

import { design } from "../../design.js";
import { Arena } from "../../base/identity/arena.js";
import type { Id } from "../../base/identity/id.js";
import { type PlaceId, type Step } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function rootOf(frame: Frame, rows: TypedRows, leaf: ExpressionId): ExpressionId {
    design();
}

/** [lld]
 * Record the base, single selector and bounds point of this projection.
 * A second access to a typed projection is a distinct evaluation.
 */
export function indexed(frame: Frame, rows: TypedRows, leaf: ExpressionId): boolean {
    design();
}

/** [lld] Preserve the field position selected on the current base, in path order. */
export function named(frame: Frame, rows: TypedRows, root: ExpressionId): SlotId | null {
    design();
}

/** [lld] Represent an indirect access as a projection through the retained loan. */
export function through(frame: mut<Frame>, slot: SlotId): PlaceId {
    design();
}

export function projected(
    frame: mut<Frame>,
    rows: TypedRows,
    leaf: ExpressionId,
    root: SlotId,
    cell: boolean,
): PlaceId {
    design();
}

export class Segment implements ImplicitlyCopyable {
    readonly leaf: ExpressionId;
    readonly next: Id<Segment> | null;

    constructor(leaf: ExpressionId, next: Id<Segment> | null) {
        design();
    }

    place(frame: mut<Frame>, rows: TypedRows, root: SlotId, segments: Arena<Segment>): PlaceId {
        design();
    }
}

export function extended(frame: mut<Frame>, parent: PlaceId, step: Id<Step>, type: TypeId): PlaceId {
    design();
}
