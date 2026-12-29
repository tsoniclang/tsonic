/** [lld]
 * Owns: matching a consuming proof use to the expression that supplied it.
 * Retain no second graph. Use the verified body, its operation links and
 * the unique slot suppliers already computed by Fillers.
 */

import { design } from "../../design.js";
import type { borrow } from "../../platform/core.js";
import type { Fillers } from "./fillers.js";
import type { Child } from "./links.js";
import type { Test as Presence } from "../operations/compute.js";
import type { SlotId } from "../storage/slot.js";
import type { ExpressionRef, Occurrence } from "./structure.js";
import type { Use, Verified } from "./verified.js";

/** [lld] Compare family, body stamp and position. */
export function sameNode(left: Occurrence, right: Occurrence): boolean {
    design();
}

/** [lld]
 * Trace the result of the coalescing decision through its unique producer.
 * Return the test on the subject, allowing one outer negation of the absent
 * alternatives. Each step must be a reached observation of the same parent,
 * in order. Compare the test result with the supplied slot to tell whether
 * the decision takes the test directly or its negation.
 */
export function observedPresence(
    code: Verified,
    makers: Fillers,
    parent: ExpressionRef,
    result: SlotId,
): Presence | null {
    design();
}

/** [lld] Verify each use against the recorded producers of its own child. */
export class OperandSources {
    /** [lld] Share the same unique producer index with implicit operands and support tracing. */
    readonly makers: borrow<Fillers, makers>;

    /** [lld]
     * Index each joined temporary once. All reachable producers must install
     * the result of one conditional, short circuit or coalescence. A change
     * loan, a different owner or another writer prevents a unique answer.
     */
    constructor(code: Verified, makers: Fillers) {
        design();
    }

    /** [lld]
     * Require the exact literal or read root. A whole temporary may carry
     * that read through its own earlier copy. For a decision that outlives
     * its expression scope, follow the controlling statement’s installation
     * of that copy, never a different statement's saved condition.
     * For coalescence the decision reads the presence test, not the union
     * itself. Require the enclosing coalescence's own observation. A test
     * of the absent alternatives feeds its exact negation in the next
     * observation. Trace each whole temporary to its unique producer.
     * The left read either lends its place, observed through exactly one
     * dereference, or owns a moved or copied value observed directly.
     * Check the acquisition point, mode and original binding in both
     * cases. An owned read of a module constant can borrow it for this
     * observation. A known presence decision consumes a boolean answer
     * at the left child's Test, distinct from the input literal.
     * A saved left operand may name the result of the copy at its own take
     * point. Match that result binding and the actual read of the source.
     * Do not mistake a place below a temporary for the whole temporary.
     *
     * A copied or explicitly moved value lent as a read input needs its
     * own acquisition before handoff. The unique Copy or Move must belong
     * to that Read and name its binding. Follow only recorded widening and literal storage back to
     * this child. Check owner, mode, reachability and decreasing phase on
     * the walk. A Prefix passes on the value of its result child only.
     * Follow that edge through nested prefixes while retaining the
     * caller's handoff. No earlier effect can supply the result.
     * Reject another child’s producer even when types agree.
     */
    accepts(code: Verified, edge: Child, parent: Occurrence | null, use: Use): boolean {
        design();
    }
}
