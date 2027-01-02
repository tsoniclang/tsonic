/** [lld]
 * Owns: Native Rust scalar arithmetic and conversions.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import type { OpenForm, OpenNumber } from "@types/builtins/open-numbers";
import type { Id } from "@base/identity/id";
import type { mut, owned } from "@platform/core";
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

/** [lld] A selected numeric operation and the exact predicate justifying it.
 * Use operator syntax for a native binary expression. A runtime method
 * consumes its operands in order. Only a checked result can propagate
 * failure. An unchecked invocation of the same method is proven total.
 * Positive is the identity and complement uses Rust Not. */
export class NumericRule {
    readonly bound: string | null;
    readonly binary: BinaryOperator | null;
    readonly method: string | null;
    readonly checked: boolean;

    constructor(
        bound: owned<string | null>,
        binary: BinaryOperator | null,
        method: owned<string | null>,
        checked: boolean,
    ) {
        design();
    }
}

/** [lld] Select a Rust operation from the declared open form and both
 * substituted operand types. For conversion the second is the result.
 * Bind the input to Convert of that result even when only the result varies. */
export function numericRule(form: OpenForm, left: string, right: string | null): NumericRule {
    design();
}

/** [lld] Supply the directly rounded bits of a written number for each possible domain.
 * The destination selects its encoding without a second conversion. */
export function writtenNumber(tree: mut<Tree>, number: OpenNumber, destination: string): Id<Expression> {
    design();
}

/** [lld] Read a native array length as the uint32 source constant that
 * supplied it. The const parameter has exactly that domain. */
export function lengthValue(tree: mut<Tree>, length: Id<Expression>): Id<Expression> {
    design();
}
