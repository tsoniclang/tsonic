/** [lld]
 * Owns: The source, the count, the index and the item of a loop over values, and `yield*`
 * Excludes: Whether the source can be used
 */

import type { Child, Pause } from "../../core/bodies/links.js";
import type { Protocol } from "../../core/bodies/statements.js";
import type { BindingRef, Point } from "../../core/bodies/structure.js";
import { design } from "../../design.js";
import { Origin } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut, type owned } from "../../platform/core.js";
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

    private constructor(origin: Origin, frame: mut<Frame>, source: SlotId, cursor: SlotId | null, acquired: Child) {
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

    /** [lld]
     * Install the delivered value in its own binding before entering the body.
     * Write the complete result of next at its advance child's Request
     * before testing for exhaustion. This is the result of this round,
     * separate from both the retained cursor and the delivered item.
     * Keep Request as Cursor.advance.take and the null Test of that result
     * as Cursor.advance.decision. Yes exhausts the cursor. No precedes delivery.
     * After a cursor has ruled out exhaustion, projecting the present arm
     * implements this delivery. Keep the loan or move of that arm at ProofOnly
     * and the single write at Deliver. There is no separate source operand.
     */
    item(frame: mut<Frame>, rows: TypedRows, action: Iteration): Point {
        design();
    }

    /** [lld]
     * Attach the single body, the two jump destinations and the supplied
     * delivery to the acquired source. Use this same completion for the
     * ordinary traversal and the synthesized offer body of yield*.
     * Carry the source loop label, or null for a synthesized traversal.
     * End any cursor expression before closing the outer source scope.
     * The frame then names that scope until its block is removed.
     * Keep normal exhaustion separate from failure, break and producer close.
     */
    close(
        frame: mut<Frame>,
        protocol: owned<Protocol<Child>>,
        item: BindingRef,
        deliver: Point,
        label: string | null,
    ): void {
        design();
    }
}

/** [lld]
 * Lower yield* once as a Producer Traversal whose body is an ordinary
 * Offer of the delivered item. Use the existing Walk and the source site
 * of the delegation. Acquire the producer once. Each successful request
 * initializes one round binding. Transfer its value with the checked
 * access and offer it once. End the round before the next request.
 * Keep any asynchronous request suspension separate from the offer.
 * Exhaustion leaves the traversal. A failed request can reach a handler
 * enclosing the yield. Closing a suspended offer follows its closed
 * departure, including the producer end and its failure successor,
 * bypassing that handler. Retain no separate delegation protocol.
 */
export function relay(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Relaying): void {
    design();
}
