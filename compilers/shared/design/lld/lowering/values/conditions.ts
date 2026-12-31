/** [lld]
 * Owns: Tests, conditional results and short circuit blocks
 * Excludes: Choosing a type
 */

import { design } from "../../design.js";
import type { Point } from "../../core/bodies/structure.js";
import type { Block } from "../../core/storage/block.js";
import type { Operand, Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { Choice, type ExpressionId, ShortCircuit, type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Consume the evaluated value before using a known truth value. Its effects
 * and decision point survive constant reasoning until a choice is folded.
 * When evaluation gave a literal, keep its own constant identity for the
 * decision. Materialize known truth only for a nonliteral result.
 */
export function predicate(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, value: Taken | null): Operand | null {
    design();
}

/** [lld] Use the evaluated operand together with the decision point on that child. */
export class Tested implements ImplicitlyCopyable {
    readonly test: Operand;
    readonly decision: Point;

    constructor(test: Operand, decision: Point) {
        design();
    }
}

/** [lld] Close one proof block together with the exact write of its result, if any. */
export class ArmResult implements ImplicitlyCopyable {
    readonly block: Block;
    readonly install: Point | null;

    constructor(block: Block, install: Point | null) {
        design();
    }
}

/** [lld]
 * Keep the decision on the evaluating child while proof blocks are built.
 * A decisive operand has no evaluation of the skipped expression on its path.
 */
export class Fork implements ImplicitlyCopyable {
    readonly test: Operand;
    /** [lld] The evaluating child owns this point, even for two empty proof arms. */
    readonly decision: Point;
    readonly slot: SlotId | null;
    readonly mode: PassingMode;
    readonly yes: ExpressionId | null;
    readonly no: ExpressionId | null;

    constructor(
        condition: Tested,
        slot: SlotId | null,
        yes: ExpressionId | null,
        no: ExpressionId | null,
        mode: PassingMode,
    ) {
        design();
    }

    /** [lld]
     * Preserve the two result arms of a conditional or the decisive side
     * and optional second evaluation of a short circuit. The caller
     * supplies the result slot, null when no result is needed.
     */
    static begin(result: SlotId | null, source: Choice | ShortCircuit, condition: Tested, mode: PassingMode): Fork {
        design();
    }

    /** [lld] Record the point returned by install before ending this arm, including a decisive literal. */
    arm(frame: mut<Frame>, row: TypedExpression, value: Taken | null): ArmResult {
        design();
    }

    /** [lld]
     * Link the choice at the original decision with both blocks in yes/no
     * order and finish the enclosing expression exactly once.
     */
    finish(frame: mut<Frame>, row: TypedExpression, yes: Block, no: Block): SlotId | null {
        design();
    }
}
