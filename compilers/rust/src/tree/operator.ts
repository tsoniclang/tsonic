import type { ImplicitlyCopyable, uint32 } from "@platform/core";

/** The binding strength of a conversion, a pointer access and a receiver. No binary operator reaches it. */
export const rustTightest: uint32 = 9;

export class BinaryOperator implements ImplicitlyCopyable {
    readonly text: string;
    readonly method: boolean;

    constructor(text: string, method: boolean) {
        this.text = text;
        this.method = method;
    }

    // The binding strength in the grammar of Rust. A comparison takes no other comparison as an operand.
    level(): uint32 {
        const text = this.text;
        if (text === "*" || text === "/" || text === "%") {
            return 8;
        }
        if (text === "+" || text === "-") {
            return 7;
        }
        if (text === "<<" || text === ">>") {
            return 6;
        }
        if (text === "&") {
            return 5;
        }
        if (text === "^") {
            return 4;
        }
        if (text === "|") {
            return 3;
        }
        return this.compares() ? 2 : text === "&&" ? 1 : 0;
    }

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
