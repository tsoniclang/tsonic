/** [lld]
 * Replay a symbolic index with the enclosing routine's own static binders.
 * Owns: The recursion of departures and ends: an entry, its steps, their failures and the installation.
 * Get the primary word of each synthetic role from shared.
 * At direct finish let the native stack perform the certified ends after the result. All other entries retain their original evaluation and transfers.
 * Excludes: Determining liveness, invasively modifying the plan or rebuilding entry chains. The questions about a way stand in route.
 */

import type { Suspension } from "@program/targets/control/events";
import type { Event } from "@program/targets/control/events";
import type { Signal } from "@program/targets/control/bodies";
import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { InstallValue, StepRef, Entry, Ordered } from "@program/targets/control/cleanup";
import type { Departure, EntryKey } from "@program/targets/control/events";
import { Prepared } from "./input.js";
import type { CleanupInput } from "./input.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Read the named entry. Sample all guards before applying the projected entry changes once, including at NoWork, continuation and failed end. Emit PassOn, EnterCleanup or Handler according to the selected failure disposition. */
export function enterCleanup(frame: mut<Frame>, page: Source, departure: Departure, input: CleanupInput): void {
    design();
}

/** [lld] Emit one entry join for its named start. Follow NoWork, the selected ordered suffix or a general step, then success or onFailure. */
export function entryBlock(frame: mut<Frame>, page: Source, key: EntryKey, input: CleanupInput): void {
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

/** [lld] Take a completed path from the selected event exactly once, including a projected NoWork with changes. ContinueHere has no entry. In a finalizer that several ways enter, record the event for every group: with `passes` when each way goes on with the next text, otherwise with one choice by splitSignal. This includes local statement completions. A path that enters a nested finalizer selects the inner route corresponding to the currently waiting outer route. */
export function proceed(frame: mut<Frame>, page: Source, at: Point): void {
    design();
}

/** [lld] Move the supplied source into the selected destination at work.at even on the residual failed-end path. A null source consumes the prepared value of the current operation. Consume this duty once even if the native source already occupies the destination. */
export function install(frame: mut<Frame>, page: Source, work: InstallValue, prepared: Prepared | null): void {
    design();
}

/** [lld] Select by plan and position. Test the entry snapshot. For an action consume before changes, then work, branching to success or the exact residual failed departure including Install. Read Entry.install on that action without entering the entry again. End both arms before Guarded.join and write the join once, preserving the enclosing exclusive stop. */
export function writeStep(
    frame: mut<Frame>,
    page: Source,
    at: StepRef,
    input: CleanupInput,
    stop: StepRef | null,
): void {
    design();
}

/** [lld] Enter at start.index. Skip false ends with their before changes. Clear active duties before consuming them. Keep the last escaping failure through all remaining ends and use entry.onFailure. */
export function writeOrdered(frame: mut<Frame>, page: Source, entry: Entry, order: Ordered, input: CleanupInput): void {
    design();
}

/** [lld] At a grouped site emit one match on the innermost waiting route for a replacement, failure, leave, local finalizer completion or cancellation. Stage a return operand before the choice. Each way of a waiting offer ends the binding under which it offers the value. A waiting offer occurs only in a protected body or handler, never in a finalizer. */
export function splitSignal(
    frame: mut<Frame>,
    page: Source,
    event: Event,
    signal: Signal,
    input: CleanupInput | Suspension | ExpressionId,
): boolean {
    design();
}
