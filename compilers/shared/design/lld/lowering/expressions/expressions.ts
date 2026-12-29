/** [lld]
 * Owns: Explicit expression stack, ordered inputs and suspended arms
 * Excludes: Statement nesting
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
 * Keep a quotation as OpenQuotation at its parameter position, without a
 * read of the proof temporary. Lower default array initialization to Fill
 * without child inputs. The same completion point owns its ArrayFill proof.
 * Written array elements are individual inputs of Construct.
 * When a call used as a statement yields an owned task, finish the
 * call once, then wrap it in a void Start with background set. Its
 * Handoff consumes the exact result and owns the Background operation.
 * Keep a possible transfer for an open result until specialization.
 * A failed call cannot reach this point. Reading, moving or retaining
 * an existing task on its own introduces no background execution.
 * A clone with a selected routine evaluates its operand once as a read
 * of the checked view and invokes that routine with the read argument.
 * Preserve the ordinary call handoff and invoke even for a symbolic
 * clone. A clone without a routine is a plain copy of the place.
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
