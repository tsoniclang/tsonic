/** [lld]
 * Bind contextual starts and their continuations to the points that own them.
 * Suspension and cleanup use the same outcomes as ordinary execution.
 * Locate starts and arrivals in the same body outline that determined the homes.
 */

import { design } from "../../../design.js";
import type { Pause } from "../../../core/bodies/links.js";
import type { ActionId, StartId } from "../../../core/bodies/release.js";
import type { Occurrence, Point, StatementRef } from "../../../core/bodies/structure.js";
import type { borrow, origins, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { Departure, EntryKey, Event, Suspension } from "./events.js";
import type { Actions, Flags } from "./exits.js";
import type { SignalOwners } from "./signals.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Partition starts by occurrence, phase, complete waiting and closing chains
 * and signal. Preserve the pending reason, payload and rights at each nesting
 * level, innermost first. Resolve each destination from its linked occurrence,
 * including an empty block, step, loop exit, handler, finalizer and caller.
 * An empty arm of the cursor's null test belongs to the choice at
 * that test. Link it to the incoming answer as for every empty choice.
 * The present arm rejoins the test's completion before delivery.
 * Only the end of a round goes to the traversal's continue point.
 * At the Leave of an explicit return or throw escaping a finalizer,
 * exclude displaced waits from the new transfer. Preserve cleanup of
 * displaced payloads, guards, failed ends and the surviving destination.
 * Never resume displaced work. For Store or Update at replace and Leave at
 * left, publish one Outcomes when all incoming transfers agree on changes,
 * ends, installation, residual failures, payload and destination. Preserve
 * surviving waits. Otherwise retain each distinct entry, even with equal
 * visible contexts. No writer may choose a representative.
 * Evaluate the operand first in its incoming context. An inner catch that
 * keeps the finalizer active and normal fallthrough retain their resumptions.
 * Resolve all arrivals and saved continuations through the named signal
 * owner. Sequence fallthrough presents the final outcome, including entry
 * to a finalizer. No public continuation can refer to ProofOnly.
 * Bind every FinalizeAt to the destination Sequence.enter row for the
 * verifier's actual wait, including its saved payload, resume and outer
 * chains. Starts indexes the verified continuation run once. Enter has
 * one local completion per entered wait, even in an empty sequence.
 * Apply this to direct arrivals, saved continuations and failed
 * ends. Keep this entry distinct across different waits, even if its
 * local work is identical. Interior events select against that saved
 * Context using Event.index. In every waiting chain, give each link its
 * own Starts.context index as Waiting.entry, even for an outer wait.
 * Never forward a local index to another event.
 * Keep the entry positions of the checked continuation run, including
 * positions with no selected arrival. Such an entry has no local work.
 * Publish interior cases only for waits a selected transfer can enter.
 * Seed with the published starts outside waits. Use the same failure
 * decision as the outcome, follow linked continuations, saved destinations
 * and action chains including selected failed ends. A start inside a wait
 * depends on that wait. A catch block is entered only from a selected
 * arrival in its surrounding context. Its normal completion cannot
 * create a finalizer case by itself. A cycle cannot make itself reachable.
 * Number suspension cases in the published order. Validate the complete
 * checked groups and frame links before projecting any away.
 * An inner finalizer saves its own destination without replacing a live
 * enclosing one. A failed end uses the surviving arrival on its own path.
 * An operation whose failure escapes a finalizer may share one outcome
 * across waits only when any success remains local and all paths agree
 * on all work and destinations. Keep the failure site, checked fault
 * and operand cleanup. An inner catch and operands of explicit overrides
 * keep their waiting contexts.
 * Apply commonLocal to completed-only phases on expressions as well as
 * statements, including an operand evaluated inside a finalizer. Share
 * only when work, changes, crossed scopes, destinations, delivered types
 * and receiver completion agree. Distinct entry keys alone do not prevent
 * sharing. Keep each surrounding wait unchanged. Apply the corresponding
 * proof to traversal exhaustion. Keep the contexts needed to evaluate
 * operands of explicit overriding returns and throws.
 * Keep distinct resumptions at the boundary of a completing finalizer.
 * Set Event.resumesWaiting only on its reachable fallthrough when each
 * completion resumes the corresponding pending transfer without extra work.
 * Reserve a distinct first entry for each checked start before following
 * failed ends or saved continuations. Publish the same key for every
 * reference to that start. Bind its guard writes in the cleanup plan.
 * A plain initialization owns no separate replacement signal. Its
 * completion carries the installation changes on the first entry.
 * Use SignalOwners before partitioning. Each observable start has one
 * named point per path and context. Never overwrite a start carrying work.
 */
export class Departures {
    /** [lld] Reuse the same lexical scope owners for signals and cleanup regions. */
    readonly owners: origins<SignalOwners, view>;
    /** [lld] All references use this one binding and point map. */
    readonly view: borrow<Observations, view>;
    /** [lld] Account for every candidate storage release and the selected effects of each duty. */
    readonly actions: Actions;

    /** [lld] A reached operation has a Suspend start with a Possible answer. Independent of ReadyTasks.completes. */
    readonly canSuspend: boolean;

    /** [lld] First point with an unpublishable transfer or effect, for the selection diagnostic. */
    readonly conflict: Point | null;

    /** [lld] Join the selected local effect and immediate-delivery proofs with the verified starts. */
    constructor(view: Observations, ready: ReadyTasks) {
        design();
    }

    /** [lld] Give the binder the same ordered guard writes used to compare transfers. */
    flags(): borrow<Flags, this> {
        design();
    }

    /** [lld] Use Reachability for entry. An excluded occurrence has no reachable event, even at an empty phase. */
    entered(node: Occurrence): boolean {
        design();
    }

    /** [lld] Read the selected offer mark of this protected child, independently of possible leaves. */
    offers(part: StatementRef | null): boolean {
        design();
    }

    /** [lld]
     * While binding reachable starts, mark each active finalizer crossed
     * by a possible nonfailure leave originating in its body. A return
     * crosses every enclosing finalizer already running. Break and
     * continue cross only those whose extent excludes the resolved loop.
     * Account for intervening cleanup and nested finalizers before
     * sharing contexts. Do not count a pending exit entering or resuming
     * through this finalizer, a failure, a suspension or an excluded arm.
     * Read the mark by the original finalizer sequence. Null gives false.
     */
    leavesFinalizer(finalizer: StatementRef | null): boolean {
        design();
    }

    /** [lld]
     * Publish one event at each exact recorded point. Use Reachability.phases
     * independently of occurrence entry. At a phase without a checked
     * start synthesize ContinueHere only between reached phases of this
     * occurrence, skipping private proof work. With no such successor
     * leave completed absent. Exclusion of a neighboring phase proves
     * nothing about a completion at this phase. Keep explicit
     * checked signals, including failure paths at a nonreturning call.
     * A reachable Test on a decided choice has both outcomes. Publish Impossible on the
     * excluded side and the verified outcome and cleanup on the selected side. Never
     * infer a missing answer from the predicate or from the order of statements.
     * Keep the original site
     * even for a local failure in a total function. For a bound preserve its
     * evaluated operands and inclusive comparison. Publish a hidden length
     * invocation as MeasuredLength with its actual point, input and result.
     * Preserve an explicit count as a location. A nonfailing bound is
     * Proven. A possible failure is TestOnly when acknowledged and AlwaysCheck
     * otherwise. Changing test mode never changes the verifier's answer.
     * For a failing arithmetic operation use types/domains/operators.arithmeticFault.
     * A missing fault there contradicts the checked operation. Never infer one from syntax.
     *
     * Publish a single Outcomes directly, including the empty context in a
     * body without waits or protected transfers. Preserve distinct entries
     * even when their contexts coincide. Name the yes and no answers on
     * the deciding child, the failed answer on the invoking call and the
     * replacement entry on the Store or Update replace point in that
     * context. Bind a plain initialization's guard effects to completed
     * at its named install, including Declare.complete. The activation
     * must reach every later exit owing that owner, including a failed
     * end of a temporary. Preserve a catch reached only by a failed
     * end. ContinueHere is internal to a construct. Impossible requires proof.
     * Null is reserved for a signal inapplicable to the phase.
     *
     * Bind completesReceiver from the final ownership proof in each
     * reachable constructor context. Mark the root Sequence.enter when the
     * receiver has no fields. Otherwise mark the install that takes the
     * receiver from possibly incomplete to definitely whole, counting
     * trivial fields too. Use the same point for installation after a
     * failed old end. An exit before installation never completes it.
     * Preserve conditionalReceiver from that same checked start. Require
     * it exactly when a whole receiver may also enter this completion.
     * Reject a conditional marker without completion. Compare both facts
     * before sharing outcomes. No writer infers a join from prior stores.
     *
     * Independent branches can complete at different installs. At a join
     * of complete paths keep the common whole receiver with no new mark.
     * If some incoming paths remain incomplete, the next completing install
     * assembles only those paths. Preserve that distinction through loops,
     * handlers and finalizers. Replacing a field of a whole receiver does
     * not construct it again. Reject missing or inconsistent evidence before
     * publication. All other outcomes have completesReceiver false.
     *
     * Follow each possible saved return through finalizers and failed ends to
     * delivery of that same payload to the caller. Record delivered only on
     * the originating return's leave in that context. At a completing provider
     * task invocation use its resolved payload type, at a successful wait its
     * result and at an offer the delivered element. Exclude impossible delivery.
     * Resolve delivery against the original operation and its linked
     * proof point, including when the visible completion is owned by
     * an enclosing sequence. Compare these deliveries before sharing.
     * Preserve the originating module and full range for events and faults.
     * Publish the verified priorWrite for the write at its Store.install
     * or Update.install, including through a folded replacement. At a
     * Part.acquire or PatternDelivery.acquire use the destination's own
     * installation. A fresh declaration or staging slot has no earlier
     * write. Do not count the staged value as a write to its destination.
     * Keep the answer independent of projection and context sharing.
     *
     * Project each verified canGive prefix through its recorded links to the
     * matching AppendRange.install, or to the copy of the first part of an
     * Interpolate, and to its Store. Follow the proven direct or
     * conditional sources, including nested arms, without authorizing another
     * arm or a suffix. Give the store's selected reference only where certified.
     * Missing, conflicting or foreign links invalidate publication.
     */
    events(node: Occurrence): List<Event> {
        design();
    }

    /** [lld]
     * Resolve the pause and resume without replaying the completed prefix.
     * Map ReadyTasks.at to the producing call expression, closed BodyId and
     * inline resumption requirement. Derive cancellable from the possibility
     * of close while pending. Preserve that path when completion might be
     * immediate. Leave the scheduling of a ready result to the target.
     * For each frame match its own Outcomes row. Request and value select
     * completed, error selects failed, exhaustion selects exhausted. Close
     * uses closed in the same row, even inside a suspended finalizer.
     */
    suspension(pause: Pause): Suspension {
        design();
    }

    /** [lld] Resolve the applicable contextual entry for a replacement at its exact store point. */
    replacement(point: Point, context: uint32): EntryKey | null {
        design();
    }

    /** [lld] A producer's unopened frame accepts the first request or closes its owned inputs. */
    initial(): Suspension | null {
        design();
    }

    /** [lld]
     * Number the inner entry and each checked outward transition by crossed
     * scope position. Reserve preceding work at its own entry and give an
     * exit without a scope a direct entry. Keep these keys stable across
     * storage projections of the selected body.
     */
    entry(start: StartId, position: uint32): EntryKey {
        design();
    }

    /** [lld]
     * Follow the failed-end answer from the precise start and action. Preserve
     * the surviving context, replace the pending transfer and start at the
     * residual entry. Null requires proof that this action cannot fail here.
     */
    failure(start: StartId, action: ActionId): Departure | null {
        design();
    }

    /** [lld]
     * Require complete, unique signals per context, matching changes, reachable
     * arrivals and continuations, replacement entries, delivery cases,
     * failed-end tails and close. Confirm every event's owner, node and phase
     * against its actual position and every bound against its checked inputs.
     * Reject an absent, ambiguous or mismatched finalizer entry, including
     * one reached only after a failed end. Check the exact target wait.
     * Refuse a missing or conflicting answer before exposing a body.
     */
    complete(): boolean {
        design();
    }

    /** [lld] Exact number of reserved entries before any terminal destinations. */
    readonly entryCount: uint32;

    /** [lld] On success continue through the scope entries of a verified invisible completion. */
    onward(start: StartId): EntryKey | null {
        design();
    }
}
