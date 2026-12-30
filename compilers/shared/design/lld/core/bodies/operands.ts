/** [lld]
 * Owns: matching a consuming proof use to the expression that supplied it.
 * Retain no second graph. Use the verified body, its operation links and
 * the unique slot suppliers already computed by Fillers.
 */

import { design } from "../../design.js";
import type { List } from "../../platform/list.js";
import type { borrow, mut } from "../../platform/core.js";
import type { Fillers } from "./fillers.js";
import type { IdList } from "../../base/identity/list.js";
import type { OperationRow } from "../operations/operation.js";
import type { Target } from "../operations/call.js";
import type { Call } from "./expressions.js";
import type { Child, Site } from "./links.js";
import type { Test as Presence } from "../operations/compute.js";
import type { SlotId } from "../storage/slot.js";
import type { ExpressionRef, Occurrence, Phase, Point, StatementRef } from "./structure.js";
import type { Use, Verified } from "./verified.js";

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

/** [lld]
 * Match a read or projection to its own acquisition after any bounds check.
 * A loan taken from the exact temporary just copied or moved delivers that
 * result at its observation. Require that whole temporary as the referent.
 * The original access is the only acquisition of the source.
 */
export class AccessProof {
    constructor(named: Point | null) {
        design();
    }

    /** [lld] Require a single transfer at each acquisition and check its place in the result chain. */
    accept(
        this: mut<AccessProof>,
        code: Verified,
        point: Point,
        operations: IdList<OperationRow>,
        phase: Phase,
    ): boolean {
        design();
    }

    /** [lld] Every named acquisition must have been matched to an actual transfer. */
    complete(): boolean {
        design();
    }
}

/** [lld] Require the call's own handoff before invoke and that exact transfer for each input. */
export function callHandoff(
    node: ExpressionRef,
    site: Site,
    call: Call<Child, Target>,
    children: List<Child>,
): boolean {
    design();
}

/** [lld]
 * For a statement decision consuming a stored result, check that the
 * whole temporary is filled at this child's take in this statement.
 * A cursor's Test reads the presence flag of the whole result stored
 * at this child's Request. Check that write through the flag's unique producer.
 * Direct tests accept the child at the decision. Never silently look
 * through a missing installation to recover an earlier observation.
 */
export function testHandoff(
    code: Verified,
    makers: Fillers,
    parent: StatementRef,
    edge: Child,
    operations: IdList<OperationRow>,
): boolean {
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
     * Trace an input conversion back from this operand through the
     * consumer's loan or result save. Require the exact Widen, or the
     * temporary Install that replaces it, even for equal arguments.
     * A comparison or a closed arithmetic operation can read the loan
     * acquired by this child directly or through a single dereference.
     * Require the same acquisition, loan slot, mode and source root.
     * Require the exact literal or read root. A literal installed in a
     * temporary before a test supplies its own value, not an input conversion.
     * Require its declared Install point, the unique preceding write to that
     * temporary and the very same constant. A whole temporary may carry
     * that read through its own earlier copy. For a saved test, bind
     * the operand at its installation, before the separate decision.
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
     * A primitive specialization retains both proof loans of its source
     * invocation. The handoff becomes an empty Complete phase on the
     * scalar or interpolation. Follow the unique read loan through one
     * dereference for arithmetic or the taken slot for concatenation.
     * Require the same child producer and phase order as at a call.
     *
     * A copied or explicitly moved value lent as a read input uses a
     * private proof loan in the parent before handoff. The unique Copy or Move must belong
     * to that Read and name its binding. Follow only recorded widening and literal storage back to
     * this child. Check owner, mode, reachability and decreasing phase on
     * the walk. A Prefix passes on the value of its result child only.
     * Follow that edge through nested prefixes while retaining the
     * caller's handoff. On a folded arm the Prefix can own the
     * installation of its result, including a decision operand. The
     * unique whole-slot write at Install precedes the result's Complete.
     * This is a producer, separate from the caller's conversion. Continue
     * through the assigned value, advancing to a strictly inner result
     * on each such write. Require the exact producer or literal there.
     * No earlier effect or different arm can supply the result.
     * Reject another child’s producer even when types agree.
     */
    accepts(code: Verified, edge: Child, parent: Occurrence | null, use: Use): boolean {
        design();
    }
}
