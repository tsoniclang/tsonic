import { floating, type NumericKind } from "./core.js";

export type OrderedOperator = "Less" | "LessEqual" | "Greater" | "GreaterEqual";
export type SlotOperator = "Add" | "Subtract" | "Multiply" | "Divide" | "Remainder";
export type BinaryOperator = SlotOperator
    | "BitAnd" | "BitOr" | "BitXor" | "ShiftLeft" | "ShiftRight" | OrderedOperator;
export type NumericOperator = BinaryOperator | "Positive" | "Negate" | "Complement";
export type NumericFault = "Overflow" | "ZeroDivisor" | "ShiftRange" | "ConversionRange";
export type ArithmeticPolicy = "Exact" | "Wrapping" | "Checked" | "IEEE";

export function operatorSlot(operator: NumericOperator | null): SlotOperator | null {
    if (operator === "Add" || operator === "Subtract" || operator === "Multiply"
        || operator === "Divide" || operator === "Remainder") return operator;
    return null;
}

export function operatorKey(name: string): SlotOperator | null {
    if (name === "add") return "Add";
    if (name === "subtract") return "Subtract";
    if (name === "multiply") return "Multiply";
    if (name === "divide") return "Divide";
    if (name === "remainder") return "Remainder";
    return null;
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
    if (operator === "Negate" || operator === "Add" || operator === "Subtract" || operator === "Multiply"
        || operator === "Divide" || operator === "Remainder" || operator === "ShiftLeft") {
        return checked ? "Checked" : "Wrapping";
    }
    return "Exact";
}
