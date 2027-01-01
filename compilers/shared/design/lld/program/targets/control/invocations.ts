/** [lld]
 * Expose the chosen bounded entry only at its original external call.
 * Owns: Strict operand order and resolution of a verified call into its selected invocation and callback suppliers.
 * Excludes: Selecting the reachable bodies or a target calling convention.
 */

import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Child } from "../../../core/bodies/links.js";
import type { mut } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Use } from "./events.js";
import type { Literal } from "../../../core/bodies/expressions.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { StorageUses } from "../selection/storage.js";
import type { SelectionIssue } from "../selection/facts.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { Invocation } from "./bodies.js";
import type { Observations } from "./observations.js";

/** [lld] Expose the checked device literal only on the matching last argument of its invocation. */
export function deviceText(view: Observations, id: ExpressionRef): Literal | null {
    design();
}

/** [lld]
 * Resolve each local retirement input once through its own selected suppliers.
 * Require a nonempty closed set. Refuse a none action with a possible
 * failure or executor demand from invocation or the end of owned captures.
 * Report the call with a direction to the executor scope. For owner mark
 * exactly the suppliers requiring its executor. Keep caller demand separate.
 * Check the expression owner and position. Its invoke point must name
 * this same call expression and its Invoke phase, with one call operation.
 * Check that the proof inputs match the formal inputs plus any receiver.
 * Use that operation once for the selected call, callback suppliers and
 * task retention. Resolve the selected target and signature,
 * including a direct or known supplier, interface slot, function value or
 * machine operation. Signature.result, Callable.result and DispatchSlot.result
 * publish the same closed loan demands from their unified body, function
 * type and member result nodes, including calls without a known supplier.
 * Respect the domain's closed choices, executor demand,
 * acknowledgement and local failure. For a device call translate the
 * chosen instance through SelectedKernels.deviceNumber, preserving its
 * distinct binding even if its code is shared. Separate argument and post-handoff
 * failures. A missing contract or unresolved target prevents publication.
 * Publish requiresExecutor from the same edge used by Invocations. Use
 * the concrete closure entry only for the actual directCallOnly callee
 * binding. Callable.known alone cannot bypass the uniform value entry.
 * A writer preserves the chosen entry across a wait and supplies exactly
 * its selected executor input.
 *
 * Resolve callback-bearing formal inputs against the selected supplier graph once.
 * Translate each invocation to its number in this domain and preserve the two
 * executor requirements separately. Use an empty set for a proved absence,
 * including a noncallback formal. Keep an unknown set null. A receiver has its
 * own child and never shifts a published formal by one. Read retainsTask from
 * selected demand at the producer, including indirect and provider calls.
 * A direct await needs no separate root, even when the callee takes an
 * executor and can suspend. Keeping the result pending across another
 * await does. Neither executor demand nor Suspension.immediate decides
 * retention. Do not infer retention from adjacency or task type.
 * A successful invocation can return a task whose independent admission
 * is refused. Keep its local failure answer unchanged. The package leaves
 * no live registration. Preserve the error after cleanup on the task for
 * delivery through the observing wait, including after forwarding.
 * Only a background statement reports refusal through the driver report
 * slot. The explicit task.background operation propagates it to its caller.
 */
export function invocation(
    view: Observations,
    expression: ExpressionRef,
    suppliers: Suppliers,
    storage: StorageUses,
): Invocation | SelectionIssue | null {
    design();
}

/** [lld]
 * A subsequent strict operand may materialize a value before its outer
 * result. Include every nested observation saved by the ordinary use
 * decision. A further save required solely by ordering already has such
 * a witness. Cache answers by occurrence in this body, starting with a
 * zero vector. Keep the operands inside conditional arms.
 */
export function savesWithin(view: Observations, known: mut<Uint32Vector>, use: Use): boolean {
    design();
}

/** [lld]
 * Visit strict inputs from last to first, giving Observations.ordered
 * the saves within all later inputs. Preserve source order in the result.
 * Return null when an earlier effect requires unavailable storage.
 */
export function strictOperands(
    view: Observations,
    known: mut<Uint32Vector>,
    children: List<Child>,
    call: Invocation | null,
    offset: uint32,
): List<Use> | null {
    design();
}

/** [lld]
 * How the called signature takes an input. The position counts the receiver of the call, if it has one. A receiver
 * that the signature does not declare has no answer. Null also for a machine operation, whose signature states only
 * the type of its result.
 */
export function formalMode(
    program: Program,
    call: Invocation,
    position: uint32,
    received: boolean,
): PassingMode | null {
    design();
}
