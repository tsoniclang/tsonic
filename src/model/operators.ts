import { type NumericDomain } from "./type-kinds.js";
import { floating } from "./core.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";

export class Fault implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 5) throw new Error("Unknown evaluation fault");
        this.code = code;
    }

    same(other: Fault): boolean { return this.code === other.code; }
}

export const faultOverflow = new Fault(0);
export const faultZeroDivisor = new Fault(1);
export const faultShiftRange = new Fault(2);
export const faultConversionRange = new Fault(3);
export const faultBounds = new Fault(4);
export const faultThrow = new Fault(5);

export class NumericOperator implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 16) throw new Error("Unknown numeric operator");
        this.code = code;
    }

    same(other: NumericOperator): boolean { return this.code === other.code; }

    index(): uint32 { return this.code; }
}

export const opAdd = new NumericOperator(0);
export const opSubtract = new NumericOperator(1);
export const opMultiply = new NumericOperator(2);
export const opDivide = new NumericOperator(3);
export const opRemainder = new NumericOperator(4);
export const opBitAnd = new NumericOperator(5);
export const opBitOr = new NumericOperator(6);
export const opBitXor = new NumericOperator(7);
export const opShiftLeft = new NumericOperator(8);
export const opShiftRight = new NumericOperator(9);
export const opLess = new NumericOperator(10);
export const opLessEqual = new NumericOperator(11);
export const opGreater = new NumericOperator(12);
export const opGreaterEqual = new NumericOperator(13);
export const opPositive = new NumericOperator(14);
export const opNegate = new NumericOperator(15);
export const opComplement = new NumericOperator(16);

export class SlotOperator implements ImplicitlyCopyable {
    readonly operation: NumericOperator;

    constructor(operation: NumericOperator) {
        if (operation.index() > opRemainder.index()) throw new Error("Expected an overloadable operator");
        this.operation = operation;
    }

    position(): uint32 { return this.operation.index(); }
}

const slotAdd = new SlotOperator(opAdd);
const slotSubtract = new SlotOperator(opSubtract);
const slotMultiply = new SlotOperator(opMultiply);
const slotDivide = new SlotOperator(opDivide);
const slotRemainder = new SlotOperator(opRemainder);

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

export class ArithmeticPolicy implements ImplicitlyCopyable {
    private readonly code: uint32;

    constructor(code: uint32) {
        if (code > 3) throw new Error("Unknown arithmetic policy");
        this.code = code;
    }

    same(other: ArithmeticPolicy): boolean { return this.code === other.code; }
}

export const modeExact = new ArithmeticPolicy(0);
export const modeWrapping = new ArithmeticPolicy(1);
export const modeChecked = new ArithmeticPolicy(2);
export const modeIEEE = new ArithmeticPolicy(3);

export function comparison(operator: NumericOperator): boolean {
    return operator.same(opLess) || operator.same(opLessEqual) || operator.same(opGreater) || operator.same(opGreaterEqual);
}

export function shift(operator: NumericOperator): boolean {
    return operator.same(opShiftLeft) || operator.same(opShiftRight);
}

export function integerOnly(operator: NumericOperator): boolean {
    return shift(operator) || operator.same(opComplement) || operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}

export function policy(operator: NumericOperator, domain: NumericDomain, checked: boolean): ArithmeticPolicy {
    if (floating(domain)) return modeIEEE;
    if (operator.same(opNegate) || operator.same(opAdd) || operator.same(opSubtract) || operator.same(opMultiply)
        || operator.same(opDivide) || operator.same(opRemainder) || operator.same(opShiftLeft)) {
        return checked ? modeChecked : modeWrapping;
    }
    return modeExact;
}
