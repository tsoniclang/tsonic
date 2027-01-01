/** [lld]
 * The home in which an observed value waits for its use. Two questions, each with one owner. Which slot could hold the
 * value is decided here by the role of the child. Whether it has to wait is decided in held.ts.
 */

import { design } from "../../../../design.js";
import type { Child } from "../../../../core/bodies/links.js";
import type { SlotId } from "../../../../core/storage/slot.js";
import type { StableInput } from "../events.js";
import type { Observations } from "./observations.js";

/** [lld]
 * The first role that applies names the slot.
 *
 * 1. The parent acquires the value: a switch subject that it does not read in place, a retained tested value, a
 *    traversed source and the result of each cursor request. Its home is the destination of the acquisition write. A
 *    traversal of a loan keeps its source where it is, unless it is suspended.
 * 2. The child is the index of an element or of an insertion. Its home is the index that the bounds check read, so that
 *    the access uses the checked value.
 * 3. The child computes the base of a selected or lent place. Its home is the root of that place. A selector never
 *    supplies it, even with the type of the base.
 * 4. The child is lent. The new value needs an address, so its home is the whole backing of the loan. There is none for
 *    a choice of two loans. There is none for a scalar that one immediate reader of the call takes: a number, a Boolean
 *    or a character, computed or constant, with one consumer and one loan, neither captured, suspended, escaping,
 *    conditional nor partial. A target can lend such a value where it stands.
 * 5. The use takes a temporary. Its home is that temporary if `held` says so. A copy that only widens into a borrowed
 *    input has the home of its source, or the proof that the call reads the original.
 *
 * A home that cleanup requires always wins. Then follows the value that this expression itself produced for a later end.
 * Two different results leave the choice to the use. Null when the expression can stand at its use.
 *
 * `direct` is true for an operand without a place, a separation, a deferred activation and a later saved operand.
 */
export function savedIn(view: Observations, child: Child, direct: boolean): SlotId | StableInput | null {
    design();
}
