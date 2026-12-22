import { opAdd, opDivide, opMultiply, opNegate, opRemainder, opShiftLeft, opSubtract, type NumericOperator } from "../syntax/operators.js";
import { type NumericDomain } from "../names/standard.js";
import { floating } from "./domains.js";
import { type ImplicitlyCopyable } from "../platform/core.js";

import type { EvaluationFault, ArithmeticPolicy as ArithmeticName } from "../platform/vocabulary.js";

class Fault implements ImplicitlyCopyable {
    readonly label: EvaluationFault;

    constructor(label: EvaluationFault) { this.label = label; }
    same(other: Fault): boolean { return this.label === other.label; }
}

export type { Fault };

export const faultOverflow = new Fault("Overflow");
export const faultZeroDivisor = new Fault("ZeroDivisor");
export const faultShiftRange = new Fault("ShiftRange");
export const faultConversionRange = new Fault("ConversionRange");
export const faultBounds = new Fault("Bounds");
export const faultThrow = new Fault("Throw");

class ArithmeticPolicy implements ImplicitlyCopyable {
    readonly label: ArithmeticName;

    constructor(label: ArithmeticName) { this.label = label; }
    same(other: ArithmeticPolicy): boolean { return this.label === other.label; }
}

export type { ArithmeticPolicy };

export const modeExact = new ArithmeticPolicy("Exact");
export const modeWrapping = new ArithmeticPolicy("Wrapping");
export const modeChecked = new ArithmeticPolicy("Checked");
export const modeIEEE = new ArithmeticPolicy("IEEE");

export function policy(operator: NumericOperator, domain: NumericDomain, checked: boolean): ArithmeticPolicy {
    if (floating(domain)) return modeIEEE;
    if (operator.same(opNegate) || operator.same(opAdd) || operator.same(opSubtract) || operator.same(opMultiply)
        || operator.same(opDivide) || operator.same(opRemainder) || operator.same(opShiftLeft)) {
        return checked ? modeChecked : modeWrapping;
    }
    return modeExact;
}
