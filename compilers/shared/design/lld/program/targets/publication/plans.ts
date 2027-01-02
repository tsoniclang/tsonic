/** [lld] Bind checked departures to cleanup entries and their shared continuations.
 * A retained partial end of a shortened collection owns only the removed
 * range. It never consumes the source collection. */

import { design } from "../../../design.js";
import type { uint32 } from "../../../platform/core.js";
import type { Departures } from "./departures.js";
import type { CleanupPlan } from "../control/projection.js";

/** [lld]
 * Project FirstStore, Occupied or the existing conditional guard for each installation.
 * Capture that guard once before this entry changes the destination.
 * Emit a plain initialization's guard writes once, on completion. Verify
 * its installation against the write. Reserve no separate replacement key.
 * Reserve an entry per departure and crossed scope. Cut each route at
 * ScopeExit.first and after. Chain the last successful entry through
 * any invisible continuation to retain all checked scope crossings.
 * Give direct arrival after a failed end's remaining lexical work a
 * stable empty entry per terminal decision, after the reserved entries.
 * Ordered failure can enter it without repeating the remaining work.
 * Include replacement, shortening and close work
 * before the first crossing even when there is no crossing. A replacement
 * gets a separate general plan and entry, independent of the enclosing
 * lexical exit and the destination owner's exit. The entry owns a single
 * installation. Both the successful and failed old end lead to it before
 * any handler can observe the destination.
 * A plain initialization leaves no work for a prior occupant, even
 * on repeated evaluation of the same temporary. Apply the changes
 * of its verified installation on the normal completion of the named
 * install, before any subsequent change group or temporary end. Use
 * Path with an entry even when no scopes are crossed if changes survive.
 * Keep groups separate when a later sample can observe an earlier
 * write. Preserve each group's pre-write samples. Never publish a second
 * installation or leave the activation on an unvisited replacement.
 *
 * Resolve both the displaced value's end and the installation
 * through PointUses.destination. Keep the store's verified selectors
 * and owner. No private change loan is a selected storage home.
 * Use ReleaseStorage only for physical work on a whole binding.
 * Mark a range end physical only when its element is closed and no
 * application requires a semantic end. Keep the bounds of the range.
 * For a physical end below that binding use EndValue with the full
 * destination, the displaced type, no hook and storageOnly set. End
 * only that part before installing the replacement. Never promote
 * its root to the value being ended.
 *
 * Set EndValue.mayWait exactly for a semantic AsyncSequence end in a
 * Task or AsyncSequence body outside active close. Use the verified
 * closing chain at the end, including in a finalizer or a failed
 * end's residual. A pending error alone is not a close. Do not test
 * canSuspend or the producer's origin. An immediate protocol adds
 * no suspension.
 *
 * An action id and the same remaining steps do not alone authorize
 * reuse. Before reusing a step, require the same wait permission at
 * every end it represents. This includes both arms of a Select, even
 * when their join is identical. Keep the closing and ordinary versions
 * of such a choice separate when either arm differs. The unchanged
 * continuation may still be shared.
 *
 * Bind InstallValue.source to the selected saved value or constant.
 * Use null only for a result computed within this same operation and
 * consumed solely by its install. This includes the unique Store.value
 * when Homes.computed proves immediate installation on every route.
 * Prove that correspondence on each
 * path to Install, including residual work after a failed end. Preserve
 * a binding needed for another use, loan support or suspension. Missing
 * or ambiguous origin prevents publication.
 *
 * Resolve each lexical scope to its unique Sequence.enter in the selected
 * body. Use the checked scope identity, including for an empty sequence.
 * An empty specialized arm borrowing the root scope does not own it.
 * Reject conflicting owners. Only a scope without a Sequence has null
 * Region.enter. Keep this separate from acquisition of individual ends.
 *
 * Prove the interval per activation of the owning scope. Exits before
 * successful acquisition, including failure of the initializer, owe
 * nothing for that binding. Every later exit, including a failure or
 * protected transfer, must owe the same unconditional whole end once.
 * Count a failed end's residual as part of its exit, never as a new exit.
 *
 * A replacement preserves the original start when the old owner remains
 * live during destination and value evaluation and every reachable
 * replacement starts occupied. Use the checked installation for that
 * write. Both success and failure of the old end must install the new
 * owner once before control can leave or observe a vacancy. The old end
 * consumes its value, not the scope's duty to end the current occupant.
 * Neither a second initialization nor a later refill repairs an interval
 * broken by a take of the owner or a part, or by uncertain occupancy.
 *
 * Each retained guard carries the verifier's definite assignment
 * and repeat-write results alongside its fresh entry state. Keep the declaration
 * even if the first observed value always comes from a later write.
 * Use the same guard groups as transfer comparison. Bind each checked
 * start's guard writes once to its unique first entry,
 * including starts without scope crossings, replacements and failed ends.
 * Share equivalent tails without moving the writes into a common suffix.
 * A continued start reaches its own first entry only after preceding
 * work, including the end of a traversal cursor before its source and the
 * resumption of an outer transfer after finalizer cleanup.
 * For each Select use its bound continuation as Guarded.join. For
 * a conditional end this is both the skipped path and the successful
 * end's successor. Record null at the end of the local plan.
 * Sample entry guards before changes. Test each unless against its group's
 * pre-change state. Keep changes specific to a retained action in Action.before
 * or OrderedEnd.before. Clear the consumed duty before calling an end.
 * Skipping an end skips its own changes. End live parts in the checked order, a
 * shortened interval descending after publishing the new length, and an
 * unaccepted offer in its own frame. End displaced payloads at their
 * verified boundary, preserving an enclosing transfer on a locally caught
 * failure. A later escaping failure replaces the pending error.
 *
 * Use the same endedSlot as operand observation to name each cleanup owner.
 * Read the end type of a shortened interval through rangeElement.
 * Read closed type kinds and arguments directly from the selected program.
 * Plan construction neither forms a type nor owns type formation.
 *
 * Bind equal suffixes once within the scope. Require equal live parts,
 * ownership, sites, snapshots, changes, normal and failed successors and
 * surviving context. Keep distinct incoming reasons and payloads as data.
 * Certify Enter only for a whole owner occupied at body entry whose
 * verified uses preserve it and whose scope exits all owe its unconditional
 * end.
 * Mark a declaration completion as the start of an active interval only
 * when the binding has that unique initialization and remains owned until
 * its scope ends. A move, ownership gap or partial departure forbids the mark.
 * Prove Ordered while binding the work and again after projection, using the same rule.
 */
export function bindPlan(exits: Departures, bindingCount: uint32): CleanupPlan | null {
    design();
}
