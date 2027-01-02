/** [lld]
 * Owns: Completed operands, record spreads, list parts and expression result formation
 * Excludes: Visit order, pending tasks and branch selection
 *
 * Keep a quotation as OpenQuotation at its parameter position, without a
 * read of the proof temporary. Lower default array initialization to Fill
 * without child inputs. The same completion point owns its ArrayFill proof.
 * Written array elements are individual inputs of Construct.
 * Preserve the write returned by stored as Literal.install. A direct
 * constant has no staging write. Keep Closed.handoff as FunctionValue.complete
 * for every closure, including one that captures nothing.
 * For a numeric or interface Cast take the input at the Convert returned
 * with the result. For a direct computation take its inputs together at
 * the operation and use that same point for Scalar.compute. An open
 * calculation keeps this point on its children until it closes. Do not
 * add a second empty phase after delivering the result. A representation
 * preserving read has no extra conversion outcome.
 * When a call used as a statement yields an owned task, finish the
 * call once, then wrap it in a void Start with background set. Its
 * Handoff consumes the exact result and owns the Background operation.
 * Use the declared range before adding a transfer. Omit it for an
 * ordinary range. Keep a mixed handoff until specialization chooses the
 * disposal. A known task always has the ordinary background handoff.
 * A failed call cannot reach this point. Reading, moving or retaining
 * an existing task on its own introduces no background execution.
 * A clone with a selected routine evaluates its operand once as a read
 * of the checked view and invokes that routine with the read argument.
 * Preserve the ordinary call handoff and invoke even for a symbolic
 * clone. A clone without a routine is a plain copy of the place.
 * Lower every deferred member using RequirementTarget. Keep selected input modes, result rights,
 * failure edge, owner and original site. Emit the normal concrete call or numeric operation when the
 * supplier is already fixed.
 */

import { design } from "../../design.js";
import type { Arena } from "../../base/identity/arena.js";
import type { ExpressionKind } from "../../core/bodies/expressions.js";
import type { Child, OpenQuotation, OpenScalar, Pause } from "../../core/bodies/links.js";
import type { Point } from "../../core/bodies/structure.js";
import type { Target } from "../../core/operations/call.js";
import type { Taken } from "../../core/storage/place.js";
import type { mut, owned } from "../../platform/core.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { Tested, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import type { Segment } from "../places/places.js";
import type { ArmResult, Fork } from "../values/conditions.js";
import type { Fill, Snapshot } from "./arrays.js";
import type { CloneInput, Finish, IndexInput, Visit } from "./tasks.js";

type Kind = ExpressionKind<Child, Target, Pause> | OpenScalar | OpenQuotation;

/** [lld] Allocate a decision only for a returning test. Preserve the visit's requested access. */
export function finishKind(frame: mut<Frame>, visit: Visit, kind: owned<Kind>, returns: boolean): void {
    design();
}

/** [lld] Use the retained acquire when supplied. Otherwise observe the tested child once. */
export function finishTest(frame: mut<Frame>, visit: Visit, check: Tested, acquire: Point | null): void {
    design();
}

/** [lld]
 * One stack per expression walk. Each completed child contributes one result,
 * including null for void or no return. No child stack is copied or replayed.
 */
export class Results {
    constructor() {
        design();
    }
    put(this: mut<Results>, value: owned<Taken | null>): void {
        design();
    }
    take(this: mut<Results>): Taken | null {
        design();
    }
    peek(): Taken | null {
        design();
    }
    /** [lld] The stack has a result and that result is null. */
    stopped(): boolean {
        design();
    }
    /** [lld] Require exactly one result at the end of the walk. */
    single(this: mut<Results>): Taken | null {
        design();
    }

    /** [lld] Start an independent parts list for the innermost construction. */
    beginList(this: mut<Results>): void {
        design();
    }
    /** [lld] Install each reached group before evaluating the following input. */
    fill(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, task: Fill): void {
        design();
    }
    /** [lld] Keep the checked base through evaluation of its index. */
    snapshot(frame: mut<Frame>, rows: TypedRows, segments: Arena<Segment>, task: IndexInput): Snapshot {
        design();
    }
    /** [lld] Use the retained base once when forming the implicit payload arm. */
    present(
        this: mut<Results>,
        frame: mut<Frame>,
        rows: TypedRows,
        row: TypedExpression,
        fork: Fork,
    ): ArmResult | null {
        design();
    }
    /** [lld]
     * Consume exactly the reached operands and leave a null result. For a list
     * that already owns installed parts retain the partial construction as an effect.
     */
    stop(
        this: mut<Results>,
        frame: mut<Frame>,
        row: TypedExpression,
        mode: PassingMode | null,
        initial: boolean,
    ): void {
        design();
    }
    /** [lld] Finish a constant, quotation, empty construction or callable that needs no scheduled child. */
    immediate(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, row: TypedExpression, visit: Visit): boolean {
        design();
    }
    /** [lld]
     * Consume completed inputs in the order required by the checked operation.
     * Record the expression form after delivery, retaining the prepared operand point.
     * For each call form use its own arity and receiver, deliver the result,
     * close the occurrence and only then consider a background launch.
     */
    finish(this: mut<Results>, frame: mut<Frame>, rows: TypedRows, task: Finish | CloneInput): void {
        design();
    }
}
