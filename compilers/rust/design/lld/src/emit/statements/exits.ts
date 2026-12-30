/** [lld]
 * Owns: Rust transfers out of lexical constructs and through a saved finalizer.
 * Excludes: Replaying guard changes or pending work on arrival.
 */

import type { ScopeRef, Point, StatementRef } from "@core/bodies/structure";
import type { Signal } from "@program/targets/control/bodies";
import type { Use, EntryKey, Event, Suspension } from "@program/targets/control/events";
import type { Sequence } from "@core/bodies/statements";
import type { CleanupInput } from "../cleanup/entries.js";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

/** [lld] A terminal departure is direct only when every projected entry through Arrive has no work, sample or change. */
export function directFinish(page: Source, exit: Departure): boolean {
    design();
}

/** [lld] Save the pending payload and destination. Pass the full departure to enterCleanup before applying any changes. Keep the enclosing context across a caught failure. */
export function depart(
    frame: mut<Frame>,
    page: Source,
    exit: Departure,
    result: ExpressionId | null,
    input: CleanupInput,
): void {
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

/** [lld] Return the first child of a common terminal unit interval or the child count when no interval applies. */
export function chainStart(frame: Frame, page: Source, node: Sequence): uint32 {
    design();
}

/** [lld] Emit consecutive unit calls with a shared ordered end and forward the saved Result. */
export function writeChain(frame: mut<Frame>, page: Source, node: Sequence, first: uint32): void {
    design();
}

/** [lld] Compare one projected terminal end after empty links with the scope's last ordered action. */
export function lastEnd(page: Source, scope: ScopeRef, first: EntryKey, closing: boolean): boolean {
    design();
}

/** [lld] Read Cleanup.first at the departure key. Only Arrive allows a transfer without work. */
export function unchanged(page: Source, exit: Departure): boolean {
    design();
}

/** [lld] A read or literal with no saved observation or changes may stay in the native invocation. */
export function inlineInput(frame: Frame, page: Source, use: Use): boolean {
    design();
}

/** [lld] Take a completed path from the selected event exactly once, including a projected NoWork with changes. ContinueHere has no entry. */
export function proceed(frame: mut<Frame>, page: Source, at: Point): void {
    design();
}

/** [lld] Allow a native shorthand to omit a completed path only if it has no transfer work in this context. Test failed and left alternatives independently. */
export function continues(frame: Frame, page: Source, event: Event): boolean {
    design();
}

/** [lld] Emit the selected return publication and transfer. Keep native return in tail position when no work intervenes. */
export function leave(frame: mut<Frame>, page: Source, id: StatementRef, value: ExpressionId | null): void {
    design();
}

/** [lld] At a grouped site emit one match on the innermost waiting route for a replacement, failure, leave, local finalizer completion or cancellation. Stage a return operand before the choice. */
export function splitSignal(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    signal: Signal,
    input: CleanupInput | Suspension | ExpressionId,
): boolean {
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

/** [lld] Group the carries of this finalizer by selected binding type and pending mode. Assign local variants only for distinct alternatives. */
export function payloadCount(frame: mut<Frame>, page: Source, finalizer: StatementRef, first: uint32): uint32 {
    design();
}
