/** [lld]
 * Owns: The source, the count, the index and the item of a loop over values, and `yield*`
 * Excludes: Whether the source can be used
 */

import type { Child, Pause } from "../../core/bodies/links.js";
import type { Point } from "../../core/bodies/structure.js";
import { design } from "../../design.js";
import type { ScopeId } from "../../core/storage/marks.js";
import { Origin } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import { type Bound, type Iteration, type Relaying } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Build one Traversal, preserving the selected element, scalar, cursor or
 * producer protocol. Private loop counters need no public index unless a
 * value, location, required check or suspended continuation uses that
 * index. Bind the actual element position, distinct from the item.
 * For scalar progress reserve a separate uint32 binding in the checked
 * structure. Selection publishes it only when a frame needs that progress.
 * Keep the verified binding inventory and implicit input positions intact.
 */
export class Walk implements ImplicitlyCopyable {
    /** [lld]
     * One acquisition of the source or the iterator-producing call. Link
     * each owned traversal source to the slot held by its requests and
     * cleanup. For a cursor record the whole place
     * of this slot on the mutable receiver of the advance call.
     */
    readonly acquired: Child;
    /** [lld] Request made at the start of a round. */
    readonly request: Point;
    /** [lld] Suspension points for asynchronous advance only. */
    readonly waiting: Pause | null;
    /** [lld] Departure for a request that cannot deliver another item. */
    readonly exhausted: Point;

    private constructor(
        origin: Origin,
        frame: mut<Frame>,
        scope: ScopeId,
        source: SlotId,
        cursor: SlotId | null,
        acquired: Child,
    ) {
        design();
    }

    /** [lld] Acquire the source once and keep its support until exhaustion or departure. */
    static open(
        frame: mut<Frame>,
        rows: TypedRows,
        node: NodeId,
        source: ExpressionId,
        bound: Bound | null,
    ): Walk | null {
        design();
    }

    /** [lld]
     * Record the request with its advance child, exhaustion and any pending,
     * resume and close points before delivery. Preserve the actual access mode.
     */
    step(frame: mut<Frame>, element: TypeId): SlotId {
        design();
    }

    /** [lld] Install the delivered value in its own binding before entering the body. */
    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): Point {
        design();
    }

    /** [lld]
     * Attach the body, the two jump destinations and any actual close child.
     * Keep normal exhaustion separate from failure, break and producer close.
     */
    close(frame: mut<Frame>): void {
        design();
    }
}

/** [lld]
 * Keep the delegated producer and the transfer of each offered value.
 * Record the request and suspension before entering the next iteration.
 */
export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    design();
}
