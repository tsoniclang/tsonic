/** [lld]
 * Check a delivered value at the return transfer, including an implicit constructor return on the enclosing sequence. Each side must deliver its own already compared result type.
 * Compare ordered use, storage and exit rows of one template. Body stamps differ,
 * so read local positions and phases inside the established correspondence.
 * Preserve every support path, activation, saved value and failure continuation.
 * Match loop destinations and handler entries by local position, including pending
 * payload and error binding. A place inside a finally block has one row of outcomes
 * for each way into the block. Pair these rows in their order and compare the context
 * of each. Refuse a suspension.
 * Compare where control goes: the crossed scopes, the pending payload, the destination, the
 * way on and the finally blocks that still wait. The cleanup on the way is not compared. Both
 * bodies come from one source, so it can differ only by the types at the same places, and a
 * target writes it as the end operation of these types (HLD output, Storage and operations).
 * A failed arm may be missing in one body only if a requirement selects the called function
 * and the error leaves the routine without a handler or a finally block.
 * Compare numeric operations by operator, domain and arithmetic policy.
 */
import type { TypeId } from "../../types/rows/type-rows.js";
import { design } from "../../design.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";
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
/** [lld] The delivered type of each body, and whether a requirement selects the function that this event calls. */
export class Pairing implements ImplicitlyCopyable {
    readonly first: TypeId | null;
    readonly second: TypeId | null;
    readonly requirement: boolean;
    constructor(first: TypeId | null, second: TypeId | null, requirement: boolean) {
        design();
    }
}

export function events(a: List<Event>, b: List<Event>, pairing: Pairing): boolean {
    design();
}
