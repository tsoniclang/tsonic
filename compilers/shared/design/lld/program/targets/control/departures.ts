/** [lld]
 * Bind contextual starts and their continuations to the points that own them.
 * Suspension and cleanup use the same outcomes as ordinary execution.
 */

import { design } from "../../../design.js";
import type { Pause } from "../../../core/bodies/links.js";
import type { ActionId, StartId } from "../../../core/bodies/release.js";
import type { Occurrence } from "../../../core/bodies/structure.js";
import type { borrow, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { Departure, EntryKey, Event, Suspension } from "./events.js";
import type { Actions } from "./exits.js";
import type { Flags } from "./flags.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Partition starts by occurrence, phase, complete waiting and closing chains
 * and signal. Preserve the pending reason, payload and rights at each nesting
 * level, innermost first. Resolve each destination from its linked occurrence,
 * including an empty block, step, loop exit, handler, finalizer and caller.
 * Reserve entry keys before following failed ends or saved continuations.
 */
export class Departures {
    /** [lld] All references use this one binding and point map. */
    readonly view: borrow<Observations, view>;
    /** [lld] Account for every candidate storage release and the selected effects of each duty. */
    readonly actions: Actions;
    /** [lld] Preserve the verifier's ordering of changes, including guarded writes before presence changes. */
    readonly flags: Flags;

    /** [lld] Join the selected local effect and immediate-delivery proofs with the verified starts. */
    constructor(view: Observations, ready: ReadyTasks) {
        design();
    }

    /** [lld]
     * One event per recorded phase. Keep check and fault sites even when the
     * enclosing signature is total. Use Yes and No at each evaluating decision,
     * Left on a transfer and distinct Completed, Failed, Exhausted and Closed
     * exits where applicable. Keep a failed-end-only path to a catch.
     * Use ContinueHere only for an internal continuation with no transfer.
     * Impossible requires an exclusion or a selected proof for that exit.
     */
    events(node: Occurrence): List<Event> {
        design();
    }

    /** [lld]
     * Resolve the pause and resume without replaying the completed prefix.
     * Preserve a required turn or cancellation opportunity on immediate success.
     * For each frame match its own Outcomes row. Request and value select
     * Completed, error selects Failed, exhaustion selects Exhausted. Close uses
     * Closed in that same row, even inside a suspended finalizer.
     */
    suspension(pause: Pause): Suspension {
        design();
    }

    /** [lld] A producer's unopened frame accepts the first request or closes its owned inputs. */
    initial(): Suspension | null {
        design();
    }

    /** [lld]
     * Number the inner entry and each checked outward transition by crossed
     * scope position. Give an exit with no scope a direct entry too. Preserve
     * these keys for all storage projections of the selected body.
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
     * arrivals and continuations, delivery cases, failed-end tails and close.
     * Refuse a missing or conflicting answer before exposing a body.
     */
    complete(): boolean {
        design();
    }
}
