import { design } from "../../design.js";
/** [lld]
 * Owns: Operators.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import type { ImplicitlyCopyable, uint32 } from "@platform/core";

/** [lld] The binding strength of a conversion, a pointer access and a receiver. No binary operator reaches it. */
export const rustTightest: uint32 = 9;

export class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly method: boolean;

    constructor(text: string, method: boolean) {
        this.text = text;
        this.method = method;
    }
    /** [lld] The binding strength in the grammar of Rust. The printer groups an operand by it. */
    level(): uint32 {
        design();
    }

    /** [lld] The operator compares two numbers or booleans and cannot fail. Tree.quiet asks it. */
    compares(): boolean {
        const text = this.text;
        return text === "<" || text === "<=" || text === ">" || text === ">=" || text === "==" || text === "!=";
    }
}

export const rustLess = new BinaryOperator("<", false);
export const rustAtMost = new BinaryOperator("<=", false);
export const rustGreater = new BinaryOperator(">", false);
export const rustAtLeast = new BinaryOperator(">=", false);
export const rustEqual = new BinaryOperator("==", false);
export const rustDifferent = new BinaryOperator("!=", false);
export const rustConjunction = new BinaryOperator("&&", false);
export const rustDisjunction = new BinaryOperator("||", false);
export const rustAnd = new BinaryOperator("&", false);
export const rustOr = new BinaryOperator("|", false);
export const rustXor = new BinaryOperator("^", false);
export const rustPlus = new BinaryOperator("+", false);
export const rustMinus = new BinaryOperator("-", false);
export const rustTimes = new BinaryOperator("*", false);
export const rustDivide = new BinaryOperator("/", false);
export const rustRemainder = new BinaryOperator("%", false);
export const rustWrappingAdd = new BinaryOperator("wrapping_add", true);
export const rustWrappingSub = new BinaryOperator("wrapping_sub", true);
export const rustWrappingMul = new BinaryOperator("wrapping_mul", true);
/** [lld] Native integer power with a u32 exponent and normal profile behavior. */
export const rustPow = new BinaryOperator("pow", true);
export const rustWrappingPow = new BinaryOperator("wrapping_pow", true);
export const rustPowf = new BinaryOperator("powf", true);
export const rustWrappingShl = new BinaryOperator("wrapping_shl", true);
export const rustWrappingShr = new BinaryOperator("wrapping_shr", true);
export const rustWrappingDiv = new BinaryOperator("wrapping_div", true);
export const rustWrappingRem = new BinaryOperator("wrapping_rem", true);
export const rustCheckedAdd = new BinaryOperator("checked_add", true);
export const rustCheckedSub = new BinaryOperator("checked_sub", true);
export const rustCheckedPow = new BinaryOperator("checked_pow", true);
export const rustCheckedMul = new BinaryOperator("checked_mul", true);
