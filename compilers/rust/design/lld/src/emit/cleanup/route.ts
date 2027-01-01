/** [lld]
 * Owns: The questions about the way of a departure, and the arrival at its target.
 * Compare the entire terminal chain with native destruction. Check a whole-owner interval for each ordinary slot and match its actual declaration in reverse sequence or parameter order.
 * Accept ordinary field destruction and a direct Drop implementation alike when matching the selected stack order.
 * For an active whole interval use the direct storage binding or the unprojected value root. Require the native end for the binding across its routine family and exclude offer and range actions.
 * Excludes: Emitting the ends on the way.
 */

import { design } from "../../../design.js";
import type { ScopeRef, Point, StatementRef } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { EntryKey, Event, Departure, Pending, Arrival } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] A terminal departure is direct through empty entries or a complete chain of ordered native ends without guard writes, installs, samples or failure edges. */
export function directFinish(page: Source, exit: Departure): boolean {
    design();
}

/** [lld] Read Cleanup.first at the departure key. Only Arrive allows a transfer without work. */
export function unchanged(page: Source, exit: Departure): boolean {
    design();
}

/** [lld] Deliver the surviving transfer to its named continuation, handler, finalizer or Finish. An installation already executed cannot recur here. */
export function arrive(
    frame: mut<Frame>,
    page: Source,
    arrival: Arrival,
    pending: Pending,
    result: ExpressionId | null,
): void {
    design();
}

/** [lld] Finish the native interval once using writer §4. Prefer a direct result, then consecutive unit calls, a labelled block or a contained Result closure. */
export function finishInterval(frame: mut<Frame>, page: Source, exit: Departure, result: ExpressionId | null): void {
    design();
}

/** [lld] Visit one supplied arrival and its remaining continuations. A FinalizeAt moves the pending payload out, then rebinds it on successful resume. */
function continueAt(frame: mut<Frame>, page: Source, exit: Departure, arrival: Arrival, next: uint32): void {
    design();
}

/** [lld] Compare one projected terminal end after empty links with the scope's last ordered action. */
export function lastEnd(page: Source, scope: ScopeRef, first: EntryKey, closing: boolean): boolean {
    design();
}

/** [lld] Whether the text after the event is reached without other work, on each way that enters the current finalizer. */
export function continues(frame: Frame, page: Source, event: Event): boolean {
    design();
}

/** [lld] Read normal completion at the named sequence fallthrough. Reachability of the event alone does not imply normal completion. */
export function completes(frame: Frame, page: Source, id: StatementRef): boolean {
    design();
}

/** [lld] Is a missing alternative excluded at the selected decision of this use? */
export function excludesMiss(frame: Frame, page: Source, at: Point | null): boolean {
    design();
}

/** [lld] Record an event after which every way goes on with the next text, for each group of contexts. */
export function passes(frame: mut<Frame>, page: Source, event: Event): void {
    design();
}
