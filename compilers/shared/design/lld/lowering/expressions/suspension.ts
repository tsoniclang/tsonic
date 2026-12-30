/** [lld]
 * Owns: `Start`, `Await`, `Yield` and the copies of inputs for an async body
 * Excludes: Rules
 */

import type { Origin } from "../../core/storage/origin.js";
import { design } from "../../design.js";
import type { Offer } from "../../core/bodies/statements.js";
import type { Child, Pause } from "../../core/bodies/links.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Locals } from "../../typing/rows/locals.js";
import type { Yielding } from "../../typing/rows/statements.js";
import { type Frame } from "../frame/frame.js";

/** [lld]
 * Place the initial producer request on the open root before the first
 * body statement. Record its delivery and unopened close independently.
 */
export function start(frame: mut<Frame>, generator: NodeId | null): void {
    design();
}

/** [lld] Record acquisition of incoming async values before their first suspension. */
export function own(frame: mut<Frame>, locals: Locals): void {
    design();
}

/** [lld]
 * Acquire the task and finish its operand before the wait. A failure at this boundary
 * leaves the acquired task owed to the enclosing scope. A successful handoff gives the
 * frame only the task and owners still live outside its operand.
 * Keep the task child and its suspend, resume and close points. Immediate
 * delivery and resumed delivery continue after the same evaluated prefix.
 * An operand that never delivers a task ends before the wait is formed.
 */
export function wait(frame: mut<Frame>, row: TypedExpression, task: Taken | null, waiting: Pause): SlotId | null {
    design();
}

/** [lld]
 * Begin the offer lifetime, then its nested operand. The offer retains the
 * acquired value until acceptance or close. A normal resumption completes
 * this offer before any enclosing sequence or traversal can fall through.
 */
export function beginOffer(frame: mut<Frame>): void {
    design();
}

/** [lld] Acquire the item at its operand. Suspend at the statement and leave the offer scope on resumption. */
export function offer(frame: mut<Frame>, origin: Origin, operand: Origin, value: Taken): Offer<Child, Pause> {
    design();
}

/** [lld]
 * Use the delivered expression as the source of its acquisition so that a
 * retained loan identifies the value offered. Keep the statement on its occurrence.
 * Require a delivered operand before recording the Yield at its pause. Close the operand
 * at Acquire for both direct and relayed offers. Any intervening failed end prevents
 * suspension. No close or resume edge repeats an end completed at acquisition.
 * Convert the child before its transfer and attach it to that point. The producer retains
 * the offer until acceptance, including on failed delivery and close.
 */
export function give(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Yielding,
    given: Taken,
): Offer<Child, Pause> {
    design();
}
