/** [lld]
 * Prove the common cleanup of each selected scope and project the work
 * required for retained native storage. Departures owns the transfers.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "../../../core/bodies/structure.js";
import type { uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Cleanup } from "./cleanup.js";
import type { Departures } from "./departures.js";

/** [lld]
 * One private plan for this selected body. Keep the verified work, its scope
 * boundaries and the disposition of each incoming error if no work survives.
 * Retain no operations, proof arena, borrowed selection or projected result.
 */
export class CleanupPlan {
    /** [lld] Reject a dangling key, cycle, lost duty, unmatched install or incompatible successor before publication. */
    readonly valid: boolean;

    /** [lld]
     * Reserve an entry per departure and crossed scope. Cut each route at
     * ScopeExit.first and after. Include replacement, shortening and close work
     * before the first crossing even when there is no crossing. A replacement
     * gets a separate general plan and entry, independent of the enclosing
     * lexical exit and the destination owner's exit. The entry owns a single
     * installation. Both the successful and failed old end lead to it before
     * any handler can observe the destination.
     *
     * Emit changes exactly once at event completion, transfer, entry or action.
     * Sample entry guards before changes. Test each unless against its group's
     * pre-change state. Clear the consumed duty before calling an end. Skipping
     * an end skips its own changes. End live parts in the checked order, a
     * shortened interval descending after publishing the new length, and an
     * unaccepted offer in its own frame. End displaced payloads at their
     * verified boundary, preserving an enclosing transfer on a locally caught
     * failure. A later escaping failure replaces the pending error.
     *
     * Bind equal suffixes once within the scope. Require equal live parts,
     * ownership, sites, snapshots, changes, normal and failed successors and
     * surviving context. Keep distinct incoming reasons and payloads as data.
     * Prove Ordered while binding the work and again after projection, using the same rule.
     */
    constructor(exits: Departures, bindingCount: uint32) {
        design();
    }

    /** [lld]
     * Check every binding's owner and range before treating retained as a set.
     * Omit only unretained ReleaseStorage and its dependent changes. Preserve
     * observable infallible ends, independent changes, samples and destinations.
     * Drop a choice only when both resulting arms agree. Keep keys stable and
     * return a fresh projection on each call.
     *
     * Build the form from the remaining duties. Prove Ordered when all entries
     * take suffixes of one order, each end is unconditional or tested by one
     * named snapshot, and both outcomes continue through the same enabled ends.
     * A failed suffix must differ only in the pending error and have one
     * onward failure departure for that entry. Conditional order or divergent
     * tails require General. Allocate a GeneralRef per surviving general plan.
     * Resolve StepRef against that plan directly, including a local install
     * with its own key in a scope whose lexical exit is Ordered. Give every
     * empty suffix NoWork. No duties or guard state means a null region.
     *
     * Resolve incoming failures outward once. EnterCleanup names the first
     * effective scope and its exact entry. Bypass only entries with no work,
     * changes or samples. PassOn requires an unchanged error going straight
     * to the caller, with no changes, displaced payload, pending context or
     * intervening handler, finalizer or close. Handler keeps all other local
     * transfers on the attached departure. Never infer this from signature
     * failure alone. Recompute this decision for the retained set.
     */
    project(retained: List<BindingRef>): Cleanup {
        design();
    }
}
