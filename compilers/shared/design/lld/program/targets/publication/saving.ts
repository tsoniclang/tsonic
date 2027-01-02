/** [lld]
 * The home in which an observed value waits for its use. Two questions, each with one owner. Which slot could hold the
 * value is decided here by the role of the child. Whether it has to wait is decided in held.ts.
 * For a widened immediate read use the fresh operand from its computed base or single held read, subject to the same lifetime and effect checks.
 */

import { design } from "../../../design.js";
import type { Child } from "../../../core/bodies/links.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { StableInput } from "../control/events.js";
import type { Observations } from "./observations.js";

/** [lld]
 * The temporary into which this expression puts its own result. Only one that an observable end or a later use needs
 * counts, and two of them give null. For a dropped result every temporary counts. The value can move from one to the
 * next, so the last one holds it.
 */
export function producedHome(view: Observations, ref: ExpressionRef, dropped: boolean): SlotId | null {
    design();
}

/** [lld]
 * The first role that applies names the slot.
 *
 * 1. The parent acquires the value: a switch subject that it does not read in place, a retained tested value, a
 *    traversed source and the result of each cursor request. Its home is the destination of the acquisition write. A
 *    traversal of a loan keeps its source where it is, unless it is suspended.
 * 2. An access and its check must read the same index. Keep a computed or changing index once. Omit a copy only when
 *    indexSource names the original binding for both reads.
 * 3. Keep the root of a computed place if selection needs it later. An immediate test or field read ending
 *    at its parent can take a fresh value directly. Retain the base of a projected loan or forwarded place even
 *    if the value stores no loans. Retain escaping and suspended roots.
 * 4. A computed call operand with an immediate reader may stand at the call. Its value and its loan must have
 *    a single use, with no retained address, delayed activation, suspension, later saved operand or independent end.
 *    The bounds of the loan, the written operand order and the selected cleanup decide this for every type.
 * 5. The use takes a temporary. Its home is that temporary if `held` says so. A copy that only widens into a borrowed
 *    input has the home of its source, or the proof that the call reads the original.
 *
 * A home that cleanup requires always wins. Then follows the value that this expression itself produced for a later end.
 * Two different results leave the choice to the use. Null when the expression can stand at its use.
 *
 * `direct` is true for an operand without a separation, a deferred activation or a later saved operand.
 */
export function savedIn(view: Observations, child: Child, direct: boolean): SlotId | StableInput | null {
    design();
}
