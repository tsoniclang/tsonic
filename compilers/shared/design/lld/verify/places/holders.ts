/** [lld]
 * Owns: Prove which fields of a holder must be taken out at a loan
 * conflict. Only a real invalidation of one of its loans starts a query.
 * Excludes: Target representation and reconstruction of access conflicts.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Arena } from "../../base/identity/arena.js";
import type { FieldCut } from "../../core/bodies/verified.js";
import type { mut } from "../../platform/core.js";
import type { Ledger } from "./access.js";
import type { Journal } from "./journal.js";

/** [lld]
 * Follow checked predecessors from each independent field read to the
 * installation that supplies this holder. Include back edges, departures,
 * waits and matching returns through finalizers. A fresh whole installation
 * ends a search. Ignore an invalidation without a later use or release.
 * For release, start from the exact recorded departure or replacement
 * point. Visit each reachable owner list including the two arms of a
 * guard. Preserve the existing guard for conditional occupancy. Count a
 * whole end for the owned fields with storage duties, and a part end
 * only for its containing field. Never treat an unrelated slot, a spent
 * holder or a field with no duty as a consumer.
 * When tracing an end, a recorded whole drain at a predecessor stops
 * that route without demanding a field on the vacant arrival. Match
 * the exact control point. A field drain does not vacate its siblings.
 * New whole installations still stop dominance, and a source access
 * including the consumption itself still requires its own proof.
 * For an end with multiple incoming installations, group demands by
 * the introducing whole write, or entry for an original value. A
 * conflict participates only for the installations that can reach it.
 * All occupied arrivals from that installation must cross the chosen
 * boundary. Do not require the same cut on an independent replacement.
 * Keep the single-installation walk when the end has only one source.
 *
 * Prefer the first conflicting event when it dominates all affected reads.
 * Otherwise take the boundary following the last common use of the loan,
 * including its installation. It must precede the conflicts and dominate
 * the reads. Never split while the loan or the whole holder is still needed
 * on a continuation. A hook that needs the holder counts as a use.
 *
 * Record one field per boundary with all reads it supplies, including uses
 * along an unaffected arm after that boundary. A different loan in another
 * field does not prevent separation. Report the loan finding when no single
 * boundary works. Return null on exhaustion of the shared work budget.
 * Charge the shared flow budget as each predecessor set is visited, also
 * when rejecting a candidate. Stop the search on the first refusal.
 * Keep the ordinary loan check for the invalidated field. The closing
 * action observes every loan used by a hook on the holder. A hook owned
 * by a separate field follows that field and runs once at its end.
 *
 * Keep the source proof first. For a field needed only at an end,
 * reuse a proved separation only when it dominates that end in the
 * same installation. A separation on one incoming arm cannot supply
 * a common end. A common boundary subsumes all narrower boundaries
 * for that field that it dominates before a fresh installation.
 * Otherwise choose a safe
 * boundary with the same predecessor search. Do not issue a language
 * finding for physical storage alone. Retain the end at its checked
 * point. A fresh installation is independent of an earlier boundary.
 */
export function separateFields(ledger: Ledger, journal: mut<Journal>, reports: mut<Reports>): Arena<FieldCut> | null {
    design();
}
