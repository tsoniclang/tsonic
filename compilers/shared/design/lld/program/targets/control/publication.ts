/** [lld]
 * Close a selected body's executable rows over the verified facts.
 * Only Selection.body and the four reads on SelectedBody expose those rows.
 */

import { design } from "../../../design.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { uint32 } from "../../../platform/core.js";
import type { Departures } from "./departures.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { Suppliers } from "../selection/suppliers.js";
import type { TaskFields } from "../selection/task-fields.js";
import type { SelectionIssue } from "../selection/facts.js";
import type { Invocation, SelectedBody } from "./bodies.js";
import type { CleanupPlan } from "./projection.js";
import type { Observations } from "./observations.js";

/** [lld]
 * Reserve an entry per departure and crossed scope. Cut each route at
 * ScopeExit.first and after. Include replacement, shortening and close work
 * before the first crossing even when there is no crossing. A replacement
 * gets a separate general plan and entry, independent of the enclosing
 * lexical exit and the destination owner's exit. The entry owns a single
 * installation. Both the successful and failed old end lead to it before
 * any handler can observe the destination.
 *
 * Emit changes exactly once at event completion, transfer, entry or action.
 * Sample entry guards before changes. Test each unless against its group's
 * pre-change state. Clear the consumed duty before calling an end. Skipping
 * an end skips its own changes. End live parts in the checked order, a
 * shortened interval descending after publishing the new length, and an
 * unaccepted offer in its own frame. End displaced payloads at their
 * verified boundary, preserving an enclosing transfer on a locally caught
 * failure. A later escaping failure replaces the pending error.
 *
 * Bind equal suffixes once within the scope. Require equal live parts,
 * ownership, sites, snapshots, changes, normal and failed successors and
 * surviving context. Keep distinct incoming reasons and payloads as data.
 * Prove Ordered while binding the work and again after projection, using the same rule.
 */
export function bindPlan(exits: Departures, bindingCount: uint32): CleanupPlan | null {
    design();
}

/** [lld]
 * At the recorded invoke point resolve the selected target and signature,
 * including a direct or known supplier, interface slot, function value or
 * machine operation. Respect the domain's closed choices, executor demand,
 * acknowledgement and local failure. For a device call translate the
 * chosen instance through SelectedKernels.deviceNumber, preserving its
 * distinct binding even if its code is shared. Separate argument and post-handoff
 * failures. A missing contract or unresolved target prevents publication.
 *
 * Resolve callback-bearing formal inputs against the selected supplier graph once.
 * Translate each invocation to its number in this domain and preserve the two
 * executor requirements separately. Use an empty set for a proved absence,
 * including a noncallback formal. Keep an unknown set null. A receiver has its
 * own child and never shifts a published formal by one. Read retainsTask from
 * selected demand at the producer, including indirect and provider calls.
 * A direct await needs no separate root. Keeping the result pending across
 * another await does. Do not infer retention from adjacency or task type.
 */
export function invocation(view: Observations, expression: ExpressionRef, suppliers: Suppliers): Invocation | null {
    design();
}

/** [lld]
 * Bind the existing statement and expression alternatives in place order.
 * Substitute Use, Invocation, Suspension and ItemDelivery for their private inputs. Carry
 * each point and reference into the selected owner, including decisions,
 * Prefix effects inside their operand, spread installations, fallthrough,
 * traversal and loop destinations. Keep the closed definition and actuals,
 * early producer close, exact signature, receiver, captures, form, sites and
 * verified cost. Publish canSuspend from the reachable possible suspensions
 * in Departures. Transfer the complete ordered binding table once, without
 * duplicating its rows for lookup or storage planning.
 *
 * For a host with kernel bindings, index the selected launches by host
 * instance, linked call and input once. Publish a Submissions table only at
 * a submitting call. Map each formal through the same input correspondence
 * as Invocation.suppliers. Preserve position zero and null ordinary inputs.
 * Resolve a bound host callee or function value through the selected host
 * instance's choices and hostNumber. Put Forward on the expression that
 * selects the helper, never on an unrelated use of the same declaration.
 * An unresolved required destination or conflicting choice stops publication.
 *
 * On a device resolve each function capture from this instance's binding
 * environment at the original capture position. Publish its CallbackSupplier
 * on that Binding before any use, even for a nested environment. Keep distinct
 * supplier environments separate. No writer follows proof slots or searches
 * for the first invocation. Capture and call answers must agree.
 *
 * For the first certain ordinary loss follow possible selected starts and
 * their ordered work, including displacement of an owned pending result.
 * Exclude close and raising departures and skip unproved guarded releases.
 * Follow mandatory owned fields through types with ordinary structural ends.
 * A nullable link, partial remainder or custom hook alone proves no loss.
 * Preserve the losing site and the field name and declaration or unique
 * creation site. Retain no target-specific refusal or diagnostic wording.
 *
 * Require matching owner, role, type, child order, local effects and complete
 * Departures for every retained phase. Require a valid bound plan and check every
 * nested reference before ownership passes to SelectedBody. Locate a mismatch
 * at its demand and related failing site. Return no partially populated rows.
 */
export function publishBody(
    view: Observations,
    ready: ReadyTasks,
    suppliers: Suppliers,
    fields: TaskFields,
): SelectedBody | SelectionIssue {
    design();
}
