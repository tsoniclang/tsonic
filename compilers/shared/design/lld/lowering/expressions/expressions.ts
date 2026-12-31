/** [lld]
 * For a direct named test exclude the outer non-payload View from the
 * written operand. The original place, the typed proof view on Test and
 * the matched alternatives remain distinct. Do not remove a projection,
 * an acquisition, an explicit cast or the evaluation of an index.
 * Owns: Explicit expression stack, ordered inputs and suspended arms
 * Excludes: Statement nesting
 * Start a separate operand lifetime at a wait. Earlier siblings still belong to the enclosing expression.
 *
 * Stop an eager input list at its first non-returning operand. Attach
 * that operand and every prior evaluation to Prefix in the original
 * position. Emit no later operand, handoff, call or unused decision.
 * Before a list has received its leading elements, interruption keeps
 * just the reached operands. After installation, keep the list built so
 * far as the earlier effect. Its receiver owns the same installed values
 * across the terminal child, including on a failing edge.
 * A non-returning index ends the path at its reached operands. Keep
 * the base and the index in order without a fictitious bounds check.
 * Preserve the exact constant of a switch equality when lowering the
 * comparison of its retained subject. Retain the predicate as well.
 * Open a conditional, short circuit or coalescence used as a statement
 * with type void and no result slot. Pass statement position to each
 * executed result arm, including nested choices and a sole fallback.
 * A task call in that position hands off its result once. Keep the
 * predicate and the left operand as values. A choice used for its
 * value keeps the checked result type, access and conversions.
 * A bare coalescing choice uses Coalesce with one left operand and a
 * fallback. Its implicit present arm delivers the verified payload without
 * adding another child. For (A | null) ?? A the present value is A.
 * Restoring the same optional type also preserves the payload. For
 * (A | null) ?? (A | B | null) widen A to the closed result A | B | null.
 * When a projection follows or the positive arm computes a conversion
 * such as a union widening or an interface view, use Conditional. Save
 * and test the original subject once. Lower the positive operand as an
 * explicit read of the saved place, with its checked payload projection
 * before any conversion. Keep each conversion in its own arm. A normal
 * conditional continues to have two independent arm expressions.
 * The present arm is implicit only for the checked payload itself or
 * a delivery back into the very union that was tested. Adding another
 * alternative requires a Conditional with an explicit conversion of
 * the saved payload. A conversion of the fallback alone stays on the
 * fallback. Apply the same arm rule to a conditional
 * and the sole fallback of a statically absent subject. Never
 * create a conversion for a path that cannot produce a value.
 * When a present arm is possible and the place continues, the presence
 * test takes its subject at Acquire. Save that exact operand once, with
 * its existing access, and observe the saved place. The positive arm
 * projects the saved binding through its checked payload. A statically
 * absent subject has no positive place. Lower it as Prefix with the
 * subject as its single effect and the fallback as its result. Allocate
 * no decision, branch or join slot for this single path.
 * Schedule a selected clone after reading the checked view of its operand.
 * A clone without a routine remains a plain place copy. Let Results finish
 * each reached expression once. Keep deferred initializers, choices and
 * interrupted task removal on this stack.
 * Evaluate the observed operand exactly once. Retain its place and substituted predicate on an open
 * Test. Preserve existing control flow and cleanup on both successors. A static method consumes only
 * written arguments and never constructs a receiver.
 * A ScalarView reads the operand once. Its Widen operation transfers
 * that owned value at Convert without a second read. For a required check
 * publish the exact checked input after success, without recomputation
 * or another predicate call. In a dependent body wait for the application
 * to supply the answer. Do not change the effects of surrounding operands.
 * For dynamic entry keep the operand at its source position as the one
 * input of the demanded conversion call. Do not lift it out of an arm
 * or duplicate it for repeated input positions. Use the ordinary call
 * points and failure edge, including cleanup of earlier live operands.
 */

import { design } from "../../design.js";
import { type Taken } from "../../core/storage/place.js";
import { type mut } from "../../platform/core.js";
import { type PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type ExpressionId } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Keep the place and checked selectors for the whole operation. Record
 * the access requested by the caller. Stores require change access and
 * splits use their checked access. Later observations reuse the base.
 */
export function destinationRoot(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode): Taken | null {
    design();
}

/** [lld]
 * Preserve the evaluated child and any effects even for void, discarded or
 * non-returning expressions. No use is inferred from a missing proof value.
 */
export function discard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): void {
    design();
}

/** [lld]
 * Read an already bound first input once for this use. Its original
 * evaluation and the subsequent read have distinct expression identities.
 */
export function supplied(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, first: Taken): Taken | null {
    design();
}

/** [lld] Evaluate one ordinary value with the access chosen by typing. */
export function expression(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    design();
}

/** [lld]
 * Evaluate a controlling child through a test visit. Its Child.decision
 * is the point for the eventual choice, including a known boolean.
 */
export function condition(frame: mut<Frame>, rows: TypedRows, id: ExpressionId): Taken | null {
    design();
}

/** [lld]
 * Open a fresh occurrence in the iterative visit stack. Build its typed
 * alternative with ordered direct children as the proof value is prepared.
 * A literal or named read has a site even with no proof operations. Keep
 * independent observations of repeated places and the conversions on their
 * actual uses. A deferred request is a call until replaced by its constant.
 * A statically selected child retains required test effects exactly once.
 * When a known expression still needs prior effects, use a nonempty Prefix
 * at that operand. Never hoist it ahead of an earlier argument or its failure.
 * With no surviving effects use the selected result directly.
 */
export function granted(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, mode: PassingMode | null): Taken | null {
    design();
}
