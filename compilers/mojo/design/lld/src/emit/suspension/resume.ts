/** [lld]
 * Owns: Typed activation fields and continuation placement.
 * Excludes: Discovering a wait by tracing calls or recursively resuming parents.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";

/** [lld] Store the live bindings, backing coordinates, pending child or offer and the active context before arming notification. Respect required turns and cancellation on ready delivery. */
export function suspend(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    design();
}

/** [lld] Only state zero can run an unopened close or the initial observations. Receive once at the supplied ready or resumed point. A native return of a suspension signal must skip the source finalizer until actual exit or close. Restore the same context and route value, failure, request or exhaustion without reentering the prefix. */
export function resume(
    reading: Reading,
    frame: mut<Frame>,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    design();
}

/** [lld] Take the selected close path for a frame that has never started. */
export function initialClose(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    design();
}

/** [lld] Transfer the selected task into Head.inner. Register waits once. If turnRequired, Task.attach suspends once regardless of readiness. When the pending event has changes or a departure, bind the signal before those effects and return it afterwards. Otherwise suspend only while pending. Resume at the supplied delivery. */
export function awaitTask(reading: Reading, frame: mut<Frame>, wait: Suspension, task: ExpressionId): ExpressionId {
    design();
}

/** [lld] Deliver a yielded item and save its resume point. */
export function offer(
    reading: Reading,
    frame: mut<Frame>,
    wait: Suspension,
    item: ExpressionId,
    delegated: boolean,
): void {
    design();
}

/** [lld] Complete the active native task or traversal step once. A terminal departure owns its return. Pass an owned result to Base.completed. Void completion and close return the empty terminal signal. Share the return after any conditional registration that has the same continuation on both edges. */
export function finishStep(frame: mut<Frame>, item: ExpressionId | null): void {
    design();
}

/** [lld] Seal work restricted to the initial invocation. */
export function freshPrefix(frame: mut<Frame>): void {
    design();
}

/** [lld] Test for the unopened native state. */
export function atEntry(frame: mut<Frame>): ExpressionId {
    design();
}
