/** [lld]
 * Close a selected body's executable rows over the verified facts.
 * Only Selection.body and the four reads on SelectedBody expose those rows.
 */

import { design } from "../../../design.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { owned } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { ReadyTasks } from "../selection/ready.js";
import type { SelectionIssue } from "../selection/selection.js";
import type { Binding, Expression, Invocation, SelectedBody, Statement } from "./bodies.js";
import type { CleanupPlan } from "./projection.js";
import type { Observations } from "./observations.js";

/** [lld] Private storage transferred whole into one selected owner after coverage succeeds. */
export class SelectedRows {
    /** [lld] Preserve the closed statement positions and scope of every sequence. */
    readonly statements: List<Statement>;
    /** [lld] Keep one expression per evaluation including repeated projections of the same value. */
    readonly expressions: List<Expression>;
    /** [lld] Bind declarations, generated storage and implicit inputs in their own reference domain. */
    readonly bindings: List<Binding>;
    /** [lld] Keep one unfiltered cleanup with stable entries for every departure in these rows. */
    readonly cleanup: CleanupPlan;

    /** [lld] Take the completed rows without retaining proof tables, builders or selection state. */
    constructor(
        statements: owned<List<Statement>>,
        expressions: owned<List<Expression>>,
        bindings: owned<List<Binding>>,
        cleanup: owned<CleanupPlan>,
    ) {
        design();
    }
}

/** [lld]
 * At the recorded invoke point resolve the selected target and signature,
 * including a direct or known supplier, interface slot, function value or
 * machine operation. Respect the domain's closed choices, executor demand,
 * acknowledgement and local failure. Separate argument and post-handoff
 * failures. A missing contract or unresolved target prevents publication.
 */
export function invocation(view: Observations, expression: ExpressionRef): Invocation | null {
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
 * in Departures.
 *
 * Require matching owner, role, type, child order, local effects and complete
 * Departures for every retained phase. Check CleanupPlan.valid and every
 * nested reference before ownership passes to SelectedBody. Locate a mismatch
 * at its demand and related failing site. Return no partially populated rows.
 */
export function publishBody(view: Observations, ready: ReadyTasks): SelectedBody | SelectionIssue {
    design();
}
