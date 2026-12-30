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
 * ends a search. Ignore an invalidation without a later use.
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
 */
export function separateFields(ledger: Ledger, journal: mut<Journal>, reports: mut<Reports>): Arena<FieldCut> | null {
    design();
}
