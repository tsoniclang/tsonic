import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";
import type { NumericOperator as OperatorName } from "../../platform/vocabulary.js";

class NumericOperator implements ImplicitlyCopyable {
    readonly label: OperatorName;

    constructor(label: OperatorName) {
        this.label = label;
    }
    same(other: NumericOperator): boolean {
        return this.label === other.label;
    }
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

// A computed key has its own family, independent of properties of the same spelling.
class SlotOperator implements ImplicitlyCopyable {
    readonly operation: NumericOperator | null;
    readonly position: uint32;
    // The name of the member without its brackets.
    readonly name: string;

    constructor(operation: NumericOperator | null, position: uint32, name: string) {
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

export const slotClone = new SlotOperator(null, 5, "operators.clone");
export const slotIndex = new SlotOperator(null, 6, "operators.index");
export const slotIndexMut = new SlotOperator(null, 7, "operators.indexMut");
export const slotDeref = new SlotOperator(null, 8, "operators.deref");
export const slotDerefMut = new SlotOperator(null, 9, "operators.derefMut");
export const slotIterate = new SlotOperator(null, 10, "operators.iterate");
export const slotNext = new SlotOperator(null, 11, "operators.next");

export function operatorSlot(operator: NumericOperator | null): SlotOperator | null {
    if (operator === null) {
        return null;
    }
    if (operator.same(opAdd)) {
        return slotAdd;
    }
    if (operator.same(opSubtract)) {
        return slotSubtract;
    }
    if (operator.same(opMultiply)) {
        return slotMultiply;
    }
    if (operator.same(opDivide)) {
        return slotDivide;
    }
    if (operator.same(opRemainder)) {
        return slotRemainder;
    }
    return null;
}

export function operatorKey(name: string): SlotOperator | null {
    if (name === "clone") {
        return slotClone;
    }
    if (name === "index") {
        return slotIndex;
    }
    if (name === "indexMut") {
        return slotIndexMut;
    }
    if (name === "deref") {
        return slotDeref;
    }
    if (name === "derefMut") {
        return slotDerefMut;
    }
    if (name === "iterate") {
        return slotIterate;
    }
    if (name === "next") {
        return slotNext;
    }
    if (name === "add") {
        return slotAdd;
    }
    if (name === "subtract") {
        return slotSubtract;
    }
    if (name === "multiply") {
        return slotMultiply;
    }
    if (name === "divide") {
        return slotDivide;
    }
    if (name === "remainder") {
        return slotRemainder;
    }
    return null;
}

export function comparison(operator: NumericOperator): boolean {
    return (
        operator.same(opLess) || operator.same(opLessEqual) || operator.same(opGreater) || operator.same(opGreaterEqual)
    );
}

// `&`, `|`, `^` and shifts. The result has the type of the operands, or of the left one.
export function bits(operator: NumericOperator): boolean {
    return shift(operator) || operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}

export function shift(operator: NumericOperator): boolean {
    return operator.same(opShiftLeft) || operator.same(opShiftRight) || operator.same(opShiftRightUnsigned);
}

export function integerOnly(operator: NumericOperator): boolean {
    return bits(operator) || operator.same(opComplement);
}
