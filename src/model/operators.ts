import { floating, type NumericKind } from "./core.js";

export type OrderedOperator = "Less" | "LessEqual" | "Greater" | "GreaterEqual";
export type SlotOperator = "Add" | "Subtract" | "Multiply" | "Divide" | "Remainder";
export type BinaryOperator = SlotOperator
    | "BitAnd" | "BitOr" | "BitXor" | "ShiftLeft" | "ShiftRight" | OrderedOperator;
export type NumericOperator = BinaryOperator | "Positive" | "Negate" | "Complement";
export type NumericFault = "Overflow" | "ZeroDivisor" | "ShiftRange" | "ConversionRange";
export type ArithmeticPolicy = "Exact" | "Wrapping" | "Checked" | "IEEE";

export function overloadable(operator: NumericOperator): operator is SlotOperator {
    return operator === "Add" || operator === "Subtract" || operator === "Multiply"
        || operator === "Divide" || operator === "Remainder";
}

export function operatorKey(name: string): SlotOperator | null {
    switch (name) {
        case "add": return "Add";
        case "subtract": return "Subtract";
        case "multiply": return "Multiply";
        case "divide": return "Divide";
        case "remainder": return "Remainder";
        default: return null;
    }
}

export function comparison(operator: NumericOperator): boolean {
    return operator === "Less" || operator === "LessEqual" || operator === "Greater" || operator === "GreaterEqual";
}

export function shift(operator: NumericOperator): boolean {
    return operator === "ShiftLeft" || operator === "ShiftRight";
}

export function integerOnly(operator: NumericOperator): boolean {
    return shift(operator) || operator === "Complement" || operator === "BitAnd" || operator === "BitOr" || operator === "BitXor";
}

export function policy(operator: NumericOperator, domain: NumericKind, checked: boolean): ArithmeticPolicy {
    if (floating(domain)) return "IEEE";
    switch (operator) {
        case "Negate":
        case "Add":
        case "Subtract":
        case "Multiply":
        case "Divide":
        case "Remainder":
        case "ShiftLeft": return checked ? "Checked" : "Wrapping";
        default: return "Exact";
    }
}
