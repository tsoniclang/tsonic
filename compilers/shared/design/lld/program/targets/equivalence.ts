/** [lld]
 * Check a delivered value at the return transfer, including an implicit constructor return on the enclosing sequence. Each side must deliver its own already compared result type.
 * Compare ordered use, storage and exit rows of one template. Body stamps differ,
 * so read local positions and phases inside the established correspondence.
 * Preserve every support path, activation, saved value and failure continuation.
 * Match loop destinations and handler entries by local position, including pending
 * payload and error binding. A place inside a finally block has one row of outcomes
 * for each way into the block. Pair these rows in their order and compare the context
 * of each through the entry correspondence. Refuse a suspension.
 * A failed arm may differ only at a direct propagation already checked
 * in the entry correspondence. Retain every other outcome and compare
 * all replacement and departure keys through that same correspondence.
 * Compare numeric operations by operator, domain and arithmetic policy.
 */
import type { EntryOrder } from "./control/cleanup.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { List } from "../../platform/list.js";
import type { NumericOperation } from "../../types/domains/operators.js";
import type { Access, Event, Use, Support } from "./control/events.js";

export function access(a: Access, b: Access): boolean {
    design();
}
export function operands(a: List<Use>, b: List<Use>): boolean {
    design();
}
export function arithmetic(a: NumericOperation, b: NumericOperation): boolean {
    design();
}
export function support(a: List<Support>, b: List<Support>): boolean {
    design();
}
export function uses(a: Use | null, b: Use | null): boolean {
    design();
}
export function events(
    a: List<Event>,
    b: List<Event>,
    first: TypeId | null,
    second: TypeId | null,
    order: EntryOrder,
): boolean {
    design();
}
