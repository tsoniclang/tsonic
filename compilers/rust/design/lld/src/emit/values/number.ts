/** [lld]
 * Owns: Native Rust scalar arithmetic and conversions.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { Id } from "@base/identity/id";
import type { mut } from "@platform/core";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { NumericOperation, NumericConversion } from "@types/domains/operators";
import { type Relation } from "@types/domains/operators";
import { type BinaryOperator } from "../../tree/operator.js";

/** [lld] Preserve comparison domain and signedness. */
export function relation(which: Relation): BinaryOperator {
    design();
}

/** [lld] Choose from the closed operation for both scalar expressions and updates.
 * For integer Target use rustPlus, rustMinus, rustTimes and rustPow. For Wrapping use
 * rustWrappingAdd, rustWrappingSub, rustWrappingMul and rustWrappingPow. Do not extend
 * a choice to either child. Keep IEEE power on rustPowf. */
export function arithmetic(row: NumericOperation): BinaryOperator | null {
    design();
}

/** [lld] Preserve the operation selected by arithmetic. Keep the existing checked divisor
 * and count paths and signed minimum quotient and remainder. No profile check creates a
 * Tsonic error edge. Preserve earlier operand observations when a later operand has work. */
export function checked(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
    place: string,
): Id<Expression> | null {
    design();
}

/** [lld] For integer Negate use unary minus on a signed Target, typed zero minus the
 * single operand on an unsigned Target, and wrapping_neg on either sign for Wrapping.
 * Do not split a signed minimum literal. Preserve the other unary operations. */
export function single(tree: mut<Tree>, row: NumericOperation, value: Id<Expression>): Id<Expression> {
    design();
}

/** [lld] Emit the selected check before a conversion that would saturate or truncate differently. */
export function convert(
    tree: mut<Tree>,
    row: NumericConversion,
    value: Id<Expression>,
    place: string,
    fails: boolean,
): Id<Expression> | null {
    design();
}

/** [lld] Preserve unsigned shift semantics at the chosen width. */
export function logicalRight(
    tree: mut<Tree>,
    row: NumericOperation,
    left: Id<Expression>,
    right: Id<Expression>,
): Id<Expression> {
    design();
}
