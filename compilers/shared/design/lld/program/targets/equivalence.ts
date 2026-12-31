/** [lld]
 * Check a delivered value at the return transfer, including an implicit constructor return on the enclosing sequence. Each side must deliver its own already compared result type.
 * Compare ordered use, storage and exit rows of one template. Body stamps differ,
 * so read local positions and phases inside the established correspondence.
 * Preserve every support path, activation, saved value and failure continuation.
 * Reject unaccounted projections, suspension, handlers, guards and ends. Match direct installations, failure exits and delivered result types.
 */
import type { TypeId } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { List } from "../../platform/list.js";
import type { Event, Use, Support } from "./control/events.js";

export function support(a: List<Support>, b: List<Support>): boolean {
    design();
}
export function uses(a: Use | null, b: Use | null): boolean {
    design();
}
export function events(a: List<Event>, b: List<Event>, first: TypeId | null, second: TypeId | null): boolean {
    design();
}
