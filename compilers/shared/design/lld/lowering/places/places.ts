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

/** [lld] Follow the typed path up to its evaluated base or capture without reading the place. */
export function rootOf(frame: Frame, rows: TypedRows, leaf: ExpressionId): ExpressionId {
    design();
}

/** [lld]
 * Decide whether the path requires selector evaluation before place construction.
 * This query creates no occurrence and never chooses the result of a check.
 */
export function indexed(frame: Frame, rows: TypedRows, leaf: ExpressionId): boolean {
    design();
}

/** [lld] Resolve the input, capture, local or constructor receiver that owns the base. */
export function named(frame: Frame, rows: TypedRows, root: ExpressionId): SlotId | null {
    design();
}

/** [lld] Represent an indirect access as a projection through the retained loan. */
export function through(frame: mut<Frame>, slot: SlotId): PlaceId {
    design();
}

/** [lld]
 * Build each Projection in path order, retaining its evaluated base. A direct
 * field keeps its position. When typing supplies a shared name, emit SharedField
 * with the spelling, projection type and ordered Member(type, field) for every
 * alternative, including a null position for a member without physical storage.
 * Use the same typed member rows for the proof SharedStep. Substitution chooses
 * the final Field or SharedField after closing the actual layouts.
 *
 * Preserve the checked arm, the selected cell or its dereference, and the single
 * evaluated index with its bounds point. Each access has its own occurrence.
 * A retained selector is used from its saved binding without repeating the check.
 */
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

    /** [lld] Continue the same field and selector mapping across a suspended projection or branch. */
    place(frame: mut<Frame>, rows: TypedRows, root: SlotId, segments: Arena<Segment>): PlaceId {
        design();
    }
}

export function extended(frame: mut<Frame>, parent: PlaceId, step: Id<Step>, type: TypeId): PlaceId {
    design();
}
