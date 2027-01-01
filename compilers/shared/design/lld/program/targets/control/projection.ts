/** [lld]
 * Keep every installation's prior occupancy and any guard it reads even when no end survives.
 * Prove the common cleanup of each selected scope and project the work
 * required for retained native storage. Departures owns the transfers.
 */

import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { design } from "../../../design.js";
import type { BindingRef, Enter, Point } from "../../../core/bodies/structure.js";
import type { mut, owned } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { EntryOrder, Cleanup, End } from "./cleanup.js";

/** [lld]
 * One private plan for this selected body. Keep the verified work, its scope
 * boundaries and the disposition of each incoming error if no work survives.
 * Retain no operations, proof arena, borrowed selection or projected result.
 */
export class CleanupPlan {
    /** [lld]
     * Take the checked unfiltered duties without retaining Departures. At this
     * private boundary Entry.failure gives the terminal decision (PassOn or
     * Handler) with all work removed, or null for a nonfailure. Preserve it
     * independently of the first effective scope in a returned projection.
     * The binder shares suffixes and numbers local successors before their
     * predecessors. Entry.success may refer to any outward entry. Only a
     * physical duty's own changes belong to that duty. Independent
     * transfer changes stay on the first entry of their checked start.
     * Prove the unfiltered orders using the same rule as project. The
     * acquisition table has one row per binding. Publish Enter or the unique
     * completed acquisition only for a whole, unconditional owner duty
     * in its region. Read that same proof for ReleaseStorage of a retained
     * binding and for EndValue of the whole binding. A guard or a partial
     * location cannot certify an interval. Removing storage cannot strengthen
     * this proof.
     */
    constructor(all: owned<Cleanup>, acquisitions: owned<List<Enter | Point | null>>) {
        design();
    }

    /** [lld] Collect the end operations once per action in the unfiltered general steps, before projection selects ordered regions and retained storage. Exclude guards and installations. These are requirements, not a schedule. */
    endingUses(): List<End> {
        design();
    }

    /** [lld]
     * Compare unfiltered plans in template order. Match each entry and region by local
     * position, including initial, sampled and changed guards, ordered ends, graph steps,
     * both failure routes and installation destinations. Require corresponding storage
     * and end work. For a structural end the location determines its type. Keep explicit
     * hooks identical. Reject frame occupancy, continuations and unsupported work.
     */
    equivalent(other: CleanupPlan, order: mut<EntryOrder>): boolean {
        design();
    }

    /** [lld]
     * Check every binding's owner and range before treating retained as a set.
     * For physical duties select ReleaseStorage by its binding and
     * storageOnly EndValue by its location's root binding. For the old
     * value displaced through a dereference, also keep a storageOnly
     * EndValue if through marks its closed type. A null vector adds no
     * types. The binding that holds the loan need not own storage.
     * Never treat a field or an index alone as a dereference. Apply the
     * same test to ordered and general plans and their guards. Omit only
     * unretained physical duties and their dependent changes. Preserve
     * observable infallible ends, independent changes, samples and destinations.
     * Retain the guards read by surviving conditions, unless tests and
     * explicit frame installations, including the writes they depend on.
     * Removing an end cannot remove a guard read by an installation. Project the samples
     * and changes together. A change alone keeps an entry effective even
     * when its last physical action disappears. Drop a choice only when both
     * resulting arms agree. Redirect Guarded.join through omitted work
     * and renumber it in the same plan as the arms. If nothing remains
     * in the shared continuation its local join is null.
     * Keep keys stable and return a fresh projection
     * on each call without changing any event or departure. Preserve
     * the destination context of a FinalizeAt through failure projection.
     * Equal finalizer bodies with different entry indices are different
     * destinations.
     *
     * Build the form from the remaining duties. Prove Ordered when all entries
     * take suffixes of one order as proved by commonOrder. Preserve the
     * residual of each original entry even when the order is shared. Require each end to be unconditional or tested by one
     * named snapshot, and both outcomes continue through the same enabled ends.
     * A failed suffix must differ only in the pending error and have one
     * onward failure departure for that entry. Conditional order or divergent
     * tails require General. Allocate a GeneralRef per surviving general plan.
     * Resolve StepRef against that plan directly, including a local install
     * with its own key in a scope whose lexical exit is Ordered. Give every
     * empty suffix NoWork. No duties or guard state means a null region.
     * Keep Region.enter unchanged for every surviving region, including
     * one retaining only initial guards. Projection cannot move a lexical
     * initialization to routine entry or turn a resume into a fresh entry.
     * Keep initialRead and rewritten unchanged on each surviving guard.
     *
     * After filtering, resolve each start outward once. A projected entry
     * is effective if its start does work or it retains an installation,
     * sample or change. Memoize the first effective key or Arrive along
     * success edges. Reject a cycle of empty entries. Set each success to
     * the resolved destination of its original successor. Do not renumber
     * entries or alter a departure. Cleanup.first now resolves every start
     * in constant time, including onFailure and each failed action.
     *
     * Use that same resolution for incoming failures. EnterCleanup names
     * the first effective scope and its exact entry. Preserve any required
     * handling even if resolution gives Arrive. PassOn requires an unchanged
     * error going straight to the caller, with no changes, displaced payload,
     * pending context or intervening handler, finalizer or close. Handler keeps all other local
     * transfers on the attached departure. Never infer this from signature
     * failure alone. Recompute this decision for the retained set.
     */
    project(retained: List<BindingRef>, through: Uint32Vector | null): Cleanup {
        design();
    }
}
