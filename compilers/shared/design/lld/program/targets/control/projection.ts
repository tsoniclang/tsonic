/** [lld]
 * Own the common cleanup of each selected scope and its storage projection.
 * Starts and failures have already been resolved by Departures.
 */

import { design } from "../../../design.js";
import type { BindingRef } from "../../../core/bodies/structure.js";
import type { uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Cleanup } from "./cleanup.js";
import type { Departures } from "./departures.js";

/** [lld]
 * Cut each checked route at ScopeExit.first and after. Link inner entries
 * to the outer ones and end at Arrive. Preserve empty entries. Keep changes
 * at exactly one of event completion, transfer, scope entry or action. Sample
 * entry guards first. Test each unless against the pre-change snapshot.
 *
 * Build suffixes from the end. Share only equal work on the same live parts
 * with equal ownership, site, guard snapshot, changes, surviving context and
 * success and failure successors. Pass a different reason or payload as data.
 * A false guard bypasses both the end and its changes. Clear each consumed
 * duty before calling its hook, including an infallible but observable hook.
 *
 * Keep partial ends in verified order, shortened ranges descending after the
 * new length is installed, and the unaccepted offer in its own frame. Failure
 * replaces the pending reason and continues the residual work. End a displaced
 * value at its checked boundary. Install a replacement exactly once on either
 * outcome of the old end before the handler. Reject a dangling key, cycle,
 * lost action or mismatched successor before publishing the common rows.
 */
export function scopeCleanup(exits: Departures): Cleanup | null {
    design();
}

/** [lld]
 * Check each retained binding against the owner and binding count before
 * treating the list as a set. Filter only ReleaseStorage. Bypass its dependent
 * guard when both arms coincide. Keep independent changes, samples, semantic
 * work and all destinations. Rewrite local step positions once per scope.
 * Keep entry keys stable even when the region is null. Each call owns its
 * result and leaves the full cleanup unchanged for the next native layout.
 */
export function projectCleanup(full: Cleanup, count: uint32, retained: List<BindingRef>): Cleanup {
    design();
}
