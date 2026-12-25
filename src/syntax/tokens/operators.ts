import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NumericOperator as OperatorName } from "../../platform/vocabulary.js";

class NumericOperator implements ImplicitlyCopyable {
    readonly label: OperatorName;

    constructor(label: OperatorName) { this.label = label; }
    same(other: NumericOperator): boolean { return this.label === other.label; }
}

export type { NumericOperator };

export const opAdd = new NumericOperator("Add");
export const opSubtract = new NumericOperator("Subtract");
export const opMultiply = new NumericOperator("Multiply");
export const opDivide = new NumericOperator("Divide");
export const opRemainder = new NumericOperator("Remainder");
export const opPower = new NumericOperator("Power");
export const opBitAnd = new NumericOperator("BitAnd");
export const opBitOr = new NumericOperator("BitOr");
export const opBitXor = new NumericOperator("BitXor");
export const opShiftLeft = new NumericOperator("ShiftLeft");
export const opShiftRight = new NumericOperator("ShiftRight");
// Fills with zeros. An operation has it only for a signed type.
export const opShiftRightUnsigned = new NumericOperator("ShiftRightUnsigned");
export const opLess = new NumericOperator("Less");
export const opLessEqual = new NumericOperator("LessEqual");
export const opGreater = new NumericOperator("Greater");
export const opGreaterEqual = new NumericOperator("GreaterEqual");
export const opPositive = new NumericOperator("Positive");
export const opNegate = new NumericOperator("Negate");
export const opComplement = new NumericOperator("Complement");

// Only overloadable operators have a slot in a class's member table.
class SlotOperator implements ImplicitlyCopyable {
    readonly operation: NumericOperator;
    readonly position: uint32;
    // The name of the member without its brackets.
    readonly name: string;

    constructor(operation: NumericOperator, position: uint32, name: string) {
        this.operation = operation;
        this.position = position;
        this.name = name;
    }
}

export type { SlotOperator };

const slotAdd = new SlotOperator(opAdd, 0, "operators.add");
const slotSubtract = new SlotOperator(opSubtract, 1, "operators.subtract");
const slotMultiply = new SlotOperator(opMultiply, 2, "operators.multiply");
const slotDivide = new SlotOperator(opDivide, 3, "operators.divide");
const slotRemainder = new SlotOperator(opRemainder, 4, "operators.remainder");

export function operatorSlot(operator: NumericOperator | null): SlotOperator | null {
    if (operator === null) return null;
    if (operator.same(opAdd)) return slotAdd;
    if (operator.same(opSubtract)) return slotSubtract;
    if (operator.same(opMultiply)) return slotMultiply;
    if (operator.same(opDivide)) return slotDivide;
    if (operator.same(opRemainder)) return slotRemainder;
    return null;
}

export function operatorKey(name: string): SlotOperator | null {
    if (name === "add") return slotAdd;
    if (name === "subtract") return slotSubtract;
    if (name === "multiply") return slotMultiply;
    if (name === "divide") return slotDivide;
    if (name === "remainder") return slotRemainder;
    return null;
}

export function comparison(operator: NumericOperator): boolean {
    return operator.same(opLess) || operator.same(opLessEqual) || operator.same(opGreater) || operator.same(opGreaterEqual);
}

// `&`, `|`, `^` and shifts. The result has the type of the operands, or of the left one.
export function bits(operator: NumericOperator): boolean {
    return shift(operator) || operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}

export function shift(operator: NumericOperator): boolean {
    return operator.same(opShiftLeft) || operator.same(opShiftRight) || operator.same(opShiftRightUnsigned);
}

export function integerOnly(operator: NumericOperator): boolean {
    return shift(operator) || operator.same(opComplement) || operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}
