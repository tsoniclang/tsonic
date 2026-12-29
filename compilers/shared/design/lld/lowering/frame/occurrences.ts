/** [lld]
 * Owns: Typed child edges and phases as each occurrence is lowered through the body builder
 * Excludes: Looking up a syntax site, inspecting completed proof blocks or selecting an ownership fact
 */

import { design } from "../../design.js";
import type { Builder } from "../../core/bodies/builder.js";
import type { Construct, ExpressionKind } from "../../core/bodies/expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../core/bodies/links.js";
import type { StatementKind } from "../../core/bodies/statements.js";
import type { ExpressionRef, Point, StatementRef } from "../../core/bodies/structure.js";
import type { Target } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import type { mut, owned, uint32 } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";

/** [lld]
 * One stack per builder. Each open construct owns its immediate child results.
 * An expression result survives a void proof value. A statement result survives
 * an empty block. A nested evaluation cannot consume a sibling of its parent.
 * The producer installs each child in its named field or ordered list once.
 * Discard the stack with a refused build. Never retain the typing arenas.
 */
export class Occurrences {
    /** [lld] Start outside the root with no pending children. */
    constructor() {
        design();
    }

    /** [lld] Open the next statement before any child or proof work, including an implicit sequence. */
    statement(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin): StatementRef {
        design();
    }

    /** [lld] Return the active declaration owner even while its initializer is being evaluated. */
    enclosing(): StatementRef {
        design();
    }

    /** [lld] Open a new expression on every visit, including implicit calls and repeated projections. */
    expression(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, type: TypeId): ExpressionRef {
        design();
    }

    /** [lld]
     * Open an implicit unary call around the last completed input. Transfer
     * that single unconsumed child to the call without consuming a sibling
     * or evaluating the input again. The call supplies the parent's input.
     */
    wrap(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, type: TypeId): void {
        design();
    }

    /** [lld]
     * Close the statement at its non-returning operand. Evaluate the sole
     * child directly or retain earlier operands in a Prefix ending at that
     * child. Never invent a succeeding assignment, split or handoff.
     */
    interrupted(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin, neverType: TypeId): void {
        design();
    }

    /** [lld]
     * Close the installed part of a list with its original receiver. Keep
     * that construction as the first effect at the original operand and
     * the non-returning child as the result. Do not give that child an
     * installation point or visit later list parts.
     */
    stopConstruction(
        this: mut<Occurrences>,
        builder: mut<Builder>,
        origin: Origin,
        type: TypeId,
        installed: owned<Construct<Child>>,
        mode: PassingMode,
    ): void {
        design();
    }

    /** [lld]
     * Finish an open expression at its last evaluated child. When there
     * are prior inputs, preserve them in a Prefix, in evaluation order.
     * None is a successful handoff to the interrupted operation.
     */
    stopExpression(this: mut<Occurrences>, builder: mut<Builder>, mode: PassingMode): void {
        design();
    }

    /** [lld] Count completed inputs still belonging to the innermost evaluation. */
    remaining(): uint32 {
        design();
    }

    /** [lld] Form an evaluation statement from the non-returning loop test, without a decision. */
    testEffect(this: mut<Occurrences>, builder: mut<Builder>, origin: Origin): void {
        design();
    }

    /** [lld]
     * Read the decision reserved on the next completed test before consuming it.
     * Preserve that point through both arms. Reject a child without a decision.
     */
    decision(): Point {
        design();
    }

    /** [lld]
     * A checked element and its proof Bound use this one phase on the
     * current access. Allocate it on first demand, including a static bound.
     */
    bounds(this: mut<Occurrences>, builder: mut<Builder>): Point {
        design();
    }

    /** [lld]
     * Attach the conversion just emitted for the last completed, unconsumed
     * input. Reject a missing result or second attachment. Keep it with that
     * result until child consumes it, including when an interrupted parent
     * moves earlier inputs into a Prefix. Never attach by phase position.
     */
    convert(this: mut<Occurrences>, point: Point): void {
        design();
    }

    /** [lld]
     * Attach the next result at the exact point where the parent accepts it.
     * Transfer its own conversion independently of any shared take.
     * For a selecting test the decision may be that point. A place selection,
     * observation or conversion on the child need not be its parent's take.
     */
    child(this: mut<Occurrences>, take: Point): Child {
        design();
    }

    /** [lld]
     * Attach an ordered group at one shared take. A call hands off its
     * prepared receiver and arguments only after the last input succeeds.
     * A failing argument leaves all earlier acquisitions with the caller.
     * For separate installation points consume one child at a time.
     */
    children(this: mut<Occurrences>, count: uint32, take: Point): List<Child> {
        design();
    }

    /** [lld] Take one completed statement for a named child, such as the positive arm or loop body. */
    branch(this: mut<Occurrences>): StatementRef {
        design();
    }

    /** [lld] Transfer all remaining direct statements in the source order of this sequence. */
    sequence(this: mut<Occurrences>): List<StatementRef> {
        design();
    }

    /** [lld]
     * Require all direct children to have been consumed. Close the expression
     * through Builder and queue its identity, mode and optional test decision
     * for the parent. The evaluating child owns its observations and checks.
     * Only the consuming parent knows its take point. A result used more than
     * once needs a retained binding and distinct reads.
     */
    endExpression(
        this: mut<Occurrences>,
        builder: mut<Builder>,
        kind: owned<ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation>,
        mode: PassingMode,
        decision: Point | null,
    ): void {
        design();
    }

    /** [lld] Close a complete statement. Attach it once to its parent or close the root. */
    endStatement(this: mut<Occurrences>, builder: mut<Builder>, kind: owned<StatementKind<Child, Pause, Point>>): void {
        design();
    }
}

/** [lld] Allocate the distinct pending, resumed and close points of one wait, request or offer. */
export function pause(builder: mut<Builder>): Pause {
    design();
}
