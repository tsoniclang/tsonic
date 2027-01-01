/** [lld]
 * Check the executable occurrences against closed verification evidence.
 * Check structural sites before matching deliveries and walking proof blocks.
 * This check cannot manufacture a missing point or infer a different tree.
 * The pending binding of Protected denotes exactly its Protect finalizer's error slot.
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";

/** [lld]
 * Require one rooted sequence, one parent role per evaluation, scoped declarations
 * and bindings, enclosing jump targets and exact proof scopes, including empty
 * blocks. A switch miss may target an existing arm without another execution.
 * Require each key and guard to own its decision point and both outcomes.
 * Require Loop.exhausted exactly with a repeated test. It names the loop's
 * own Leave for the false edge, distinct from its onBreak destination.
 * Check every reference before following it. Reject cycles, orphans,
 * open choices, mismatched types, modes, phases and invalid PointUses.
 *
 * Walk the named children in their specified order. Consume each phase's links
 * in ordinal order against the proof block, operand and successor it must have.
 * Check tests and skipped children on their own edges, acquisition before each
 * install, the completed argument prefix on failure and all takes at handoff.
 * Match Coalesce.acquire to the present arm's own Acquire after the
 * decision. Null requires no such acquisition. Reject a point on the
 * fallback, on another occurrence or at a different phase.
 * Each Start and its Background proof correspond one to one at the handoff
 * of the completed call result. Reject a missing or misplaced transfer,
 * a cleared background mode or a different slot. An ordinary discarded
 * result is delivered directly and cannot carry a Start.
 * Keep Prefix at the original child. With no earlier effects its one
 * non-returning operand ends at the expression's own Complete point.
 * Require that exact link even in this case. Prior effects keep their
 * order, support and ends, and cannot cross an earlier sibling's failure.
 * Match each checked list delivery to its exact UnpackList count,
 * position, staging slot and destination. Require one move from the
 * staged value or payload at acquisition after the successful bound.
 * Match every part to the binding filled at unpacking, including
 * each staged destination. The later delivery must take that exact
 * stage and fill the authored local of this pattern, never the reverse.
 * Reject unmatched deliveries and swapped destinations.
 * Reject any true Protected.offers flag before selection. Selection
 * determines these flags from verified reachability.
 * A type-test subject taken at Acquire has a single write to a whole
 * binding at that point, with no second evaluation in its selected arm.
 * Constants and empty phases may advance without an operation. A proof-only
 * link cannot account for a required check, effect, delivery or transfer.
 *
 * Pair each reachable start with its typed continuation including waiting and
 * closing context. Check the first visit and each back edge against the loop
 * test, step or request. Revisit a pair only on a changed incoming fact. Cover
 * each route through failed ends, finalizers, resume and close. Reject an extra
 * execution, an unmatched start or an omission without verified exclusion.
 * For a cursor traversal match the acquisition write to the result
 * of the iterator call. Require the mutable receiver of advance to
 * read that same binding at an empty path on every request. A cursor
 * advance hands off at Request and owns its absence Test. Verify the
 * yes branch leaves through this traversal's exhaustion point.
 * Match every destructuring binding to the unpacked slot at acquisition,
 * including count, skipped elements and the optional tail in source order.
 * At a pattern check require a strict bound before the next pattern step.
 * Match a compound store's old observation to the selected place and
 * its saved binding to the first read. Accept a loan of the observed
 * copy only when its source is that whole copy.
 * At a conditional store match the observed value to the decision. Require
 * the right child and installation on the writing arm alone, including
 * inside its nested scopes, using the same destination. The retaining
 * arm performs no replacement. A presence test of the absent alternatives
 * requires the exact negation of its result before the branch. The absence
 * of an install requires proof that the writing arm cannot complete.
 * Require the private update binding to name exactly the old copy result.
 * A loan of that copy or a receiver loan for the private length call
 * is a ProofOnly preparation. Check its inputs and position there.
 * PointUses checks each handoff and its input transfers. Require the
 * closed invocation at its invoke point. Require Call.bounds to name
 * the inclusive check of this insertion and no check for other calls.
 * Require Scalar.compute to identify its actual calculation, at the
 * input take or at the invoke when a call became arithmetic. Require
 * an explicit conversion at the handoff of its operand.
 * Verify each explicit departure against its own Leave. Match the
 * current return's staged write to the returned slot, including when
 * another path uses the same slot for its own return.
 * Require each initializer and its operand to agree on installation. At a
 * common assembly check the receiver and ordered proof inputs against the
 * same point. For a record this is the field writes and the completion.
 * A list range, later push or generated clone field keeps its own point.
 * A machine operation installing a
 * list part belongs to precisely that part’s Install point. An indexed
 * projection may invoke the machine length operation on one receiver
 * before its bounds check. Its result must supply the length of that
 * exact check. Indexing requires a strict bound, even when the length is
 * known. An insertion allows equality. Before handing off its three inputs,
 * listInsert must read through the saved receiver, invoke listLen on that
 * loan and check its saved index inclusively against the exact result.
 * Require one list type and one owning insertion across those phases. Only
 * the private invoke can perform this length call. The insertion itself
 * must occur once at the declared invoke after handoff.
 */
export function validPoints(code: Verified): boolean {
    design();
}
