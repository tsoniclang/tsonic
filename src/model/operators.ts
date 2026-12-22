import { opAdd, opDivide, opMultiply, opNegate, opRemainder, opShiftLeft, opSubtract,
    type NumericOperator } from "../syntax/operators.js";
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

export function policy(operator: NumericOperator, domain: NumericDomain, checked: boolean): ArithmeticPolicy {
    if (floating(domain)) return modeIEEE;
    if (operator.same(opNegate) || operator.same(opAdd) || operator.same(opSubtract) || operator.same(opMultiply)
        || operator.same(opDivide) || operator.same(opRemainder) || operator.same(opShiftLeft)) {
        return checked ? modeChecked : modeWrapping;
    }
    return modeExact;
}
