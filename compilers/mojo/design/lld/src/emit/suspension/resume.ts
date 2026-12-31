/** [lld]
 * Owns: Typed activation fields and continuation placement.
 * Excludes: Discovering a wait by tracing calls or recursively resuming parents.
 */

import { design } from "../../../design.js";
import type { Suspension, Resumption } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Block } from "../../tree/block.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import { type uint32, type borrow, type mut, is } from "@platform/core";
import { If, Return } from "../../tree/statement.js";
import { complete } from "../statements/exits.js";

/** [lld] Store the live bindings, backing coordinates, pending child or offer and the active context before arming notification. Resume inline for an answered child. Retain the selected cancellation route for pending delivery. */
export function suspend(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    design();
}

/** [lld] Take the selected close path for a frame that has never started. */
export function initialClose(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    design();
}

/** [lld] Require the selected resumption for this context. Its outstanding identity tells the wait writer which task home the driver owns. Resolve the context at wait.point. Use the corresponding shared context at resume and close. */
export function activeCase(frame: Frame, wait: Suspension): borrow<Resumption, wait> {
    design();
}

/** [lld] Transfer the selected task into Head.inner. Register waits once. Task.attach registers an unanswered child. Only that branch runs pending effects and returns stepwaits. An answered child delivers inline. A wait whose closed route needs only native driver work need not emit an inline closing branch. All other waits request reentry in attach and use the selected closing branch. Clear state before the next observation, including errors. Resume at the supplied delivery. The checked failure of a suspended task belongs to its point. The native receive surfaces it. Resume owns successful delivery separately. Null for a task without a result, whose failure is still taken over. */
export function awaitTask(
    reading: Reading,
    frame: mut<Frame>,
    wait: Suspension,
    task: ExpressionId,
): ExpressionId | null {
    design();
}

/** [lld] Deliver a yielded item and save its resume point. Accept one item only. Direct and delegated yields share this path. The producer request belongs to iteration. */
export function offer(reading: Reading, frame: mut<Frame>, wait: Suspension, item: ExpressionId): void {
    design();
}

/** [lld] Complete the active native task or traversal step once. A terminal departure owns its return. Pass an owned result to Base.completed. A successful void task publishes None in Base[NoneType] so received can take its answer. Only a close or an exhausted producer returns the empty terminal signal. Share the return after any conditional registration that has the same continuation on both edges. */
export function finishStep(frame: mut<Frame>, item: ExpressionId | null, closing: boolean): void {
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

/** [lld] Package a task with no possible suspension. Use the closed result type and body dispatch number. A void result carries the native empty value. A thrown Failure is the task answer after all selected local cleanup. */
export function eagerAnswer(frame: mut<Frame>, result: ExpressionId | null, failed: boolean): ExpressionId {
    design();
}

/** [lld] Transfer the producer into Head.inner with asks. Use waits and the selected resume state only on a pending request. Reenter for cancellation before taking an answer. Return arrived for the caller to distinguish item, exhaustion and failure. Never read a task result or invent a delivered type for a request. */
export function awaitItem(reading: Reading, frame: mut<Frame>, wait: Suspension, sequence: ExpressionId): ExpressionId {
    design();
}

/** [lld] Test a nonempty interval of native labels allocated while writing one child. An interval never includes zero. */
export function returning(frame: mut<Frame>, before: uint32, after: uint32): ExpressionId {
    design();
}

/** [lld] Permit entry on normal execution or a label owned by the child. Seal preceding statements before the child and preserve this guard across subsequent suspensions. */
export function childBlock(frame: mut<Frame>, before: uint32, body: Block): void {
    design();
}

/** [lld] A branch without a suspension in its arms uses an ordinary if. Otherwise seal the prefix including the test, and enter the branch on fresh execution or a resume label in either arm. Select the yes arm by its label interval or the fresh decision. A no label continues directly in the other arm. Seal the selected child as a whole so later labels bypass it. */
export function branch(frame: mut<Frame>, first: uint32, middle: uint32, arms: If): void {
    design();
}

/** [lld] Enter two blocks by a choice that already stands in a variable at the start of the step, with the labels of the first block between `first` and `middle`. The end of a branch, and the form of a branch inside an expression, whose choice is made before its blocks are joined. */
export function resumed(frame: mut<Frame>, first: uint32, middle: uint32, arms: If): void {
    design();
}

/** [lld] At the head of a stepped or post-test loop, run the step on a fresh subsequent iteration or on resumption inside that step. The post-test belongs to this block. Skip it on entry and on resumption in a pre-test or the body. Seal it independently so a later wait cannot conceal its pending delivery. */
export function advanceStep(frame: mut<Frame>, before: uint32, first: ExpressionId, next: Block): void {
    design();
}

/** [lld] Only state zero can run an unopened close or the initial observations. Receive once at the supplied ready or resumed point. A native return of a suspension signal must skip the source finalizer until actual exit or close. Restore the same context and route value, failure, request or exhaustion without reentering the prefix. The runtime converts the close executor once at the boundary of an open frame. With that typed input run an optional close step, end the active child and guarantee the suffix in finally. An ended frame only drops its unread answer. Record only the chosen delivery signal. A direct child close is native at attach. The emitted catch or propagating call owns delivery failure. After successful value reception or the next request, enter the active context and use complete on wait.resume. Keep failed or exhausted paths at the operations that actually observe them. Never manufacture a Delivery. */
function resume(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    design();
}
