/** [lld]
 * Owns: First store and compound read, compute and write
 * Hold a reserved receiver for the initializer with the same pin as a deferred mutable argument.
 * Release it before the store. Neither its selection nor its pin invokes the mutable accessor.
 * Excludes: Deciding releases
 * Use the same selected place and read or exclusive slot evidence for an update. Evaluate base and
 * index before the right side and once only. Keep the ends on intermediate failure. Do not search
 * again by operator name.
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type Combine, Declaration, Extend, Settling, Store, Update } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Keep declaration and initialization distinct. Select a store destination
 * before its value. Preserve that place on the statement even when
 * the right operand never returns. Record replacement independently from installation so a
 * failed end follows its actual continuation. Close a store with the
 * prepared write including the checked view. When the right side
 * never returns, keep the selection, old operand and both points on
 * the statement without emitting a write.
 * A closed numeric Update owns
 * the old observation and its exact copy binding, right child, compute with its selected policy, replacement
 * and install. For open arithmetic, text extension and an operator call bind
 * the selected location once and store the OpenScalar, Interpolate or Call
 * through it. Store.previous records the selected place's copy or
 * loan and the exact binding that the first child reads. For a copy
 * passed by read, that binding is the loan of the copy. A later
 * operand may change the destination or fail before installation.
 * A StoreCondition observes the one selected destination.
 * Its decision owns Choose. Only the writing arm evaluates the value,
 * converts it to the destination type, replaces the old occupant and
 * installs the new one. Keep any widening on that value before
 * activation. The retaining arm has no conversion or store.
 * Never advance exclusive activation or
 * repeat a selector, its check or the old read. A destination that
 * cannot finish evaluates only its reached operands. A text extension
 * interrupted in a part retains the old read and preceding parts.
 */
export function assign(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Declaration | Store | Settling | Update | Extend | Combine,
): void {
    design();
}
