/** [lld]
 * Owns: Occupancy, duty, prior installation and arrival comparisons for one subject and their joins
 * Excludes: Subjects
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { ImplicitlyCopyable } from "../../platform/core.js";

export class State implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type StateId = Id<State>;

/** [lld] Vacant at a fresh declaration, before any successful installation. */
export function empty(): StateId {
    design();
}
/** [lld]
 * Vacant after an earlier installation in this lifetime. Keep the
 * absence bit and distinguish this case in the same StateId. It
 * includes empty() for absence tests, has no occupant or duty and
 * cannot by itself make presence uncertain. A later refill takes
 * fresh acquisition rank. Arrival comparisons are independent.
 */
export function vacated(): StateId {
    design();
}
/** [lld]
 * Some incoming arm has already installed a value in this lifetime.
 * An occupied arm, including an idle one, or vacated() suffices.
 * The relative order of two field arrivals is never a write.
 */
export function priorWrite(state: StateId): boolean {
    design();
}
export function idle(): StateId {
    design();
}
export function loose(): StateId {
    design();
}
export function full(): StateId {
    design();
}
export function maybe(): StateId {
    design();
}
export function unfinished(): StateId {
    design();
}
export function possible(): StateId {
    design();
}

/** [lld] Union of cases. Joining two kinds of absence preserves the earlier write and remains vacant. */
export function joined(one: StateId, two: StateId): StateId {
    design();
}

export function includes(state: StateId, part: StateId): boolean {
    design();
}

export function whole(state: StateId): boolean {
    design();
}
export function incomplete(state: StateId): boolean {
    design();
}
export function settled(state: StateId): boolean {
    design();
}
export function lenient(state: StateId): boolean {
    design();
}
export function present(state: StateId): boolean {
    design();
}
export function unsure(state: StateId): boolean {
    design();
}

export function lesser(one: StateId, other: StateId): StateId {
    design();
}

export function greater(one: StateId, other: StateId): StateId {
    design();
}
