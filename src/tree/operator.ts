import type { ImplicitlyCopyable } from "@platform/core";

export class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly method: boolean;

    constructor(text: string, method: boolean) {
        this.text = text;
        this.method = method;
    }
}

export const rustLess = new BinaryOperator("<", false);
export const rustAtMost = new BinaryOperator("<=", false);
export const rustGreater = new BinaryOperator(">", false);
export const rustAtLeast = new BinaryOperator(">=", false);
export const rustEqual = new BinaryOperator("==", false);
export const rustDifferent = new BinaryOperator("!=", false);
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

export const rustContains = new BinaryOperator("contains", true);
export const rustStartsWith = new BinaryOperator("starts_with", true);
export const rustEndsWith = new BinaryOperator("ends_with", true);
