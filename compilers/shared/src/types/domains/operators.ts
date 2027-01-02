import {
    opAdd,
    opBitAnd,
    opDivide,
    opGreater,
    opGreaterEqual,
    opLess,
    opLessEqual,
    opMultiply,
    opNegate,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    type NumericOperator,
    shift,
} from "../../syntax/tokens/operators.js";
import type { WrappingOperator } from "../../names/declarations/core.js";
import { domainUInt32, type NumericDomain } from "../../names/declarations/standard.js";
import { conversionRule, convertIntegerModulo, convertPreserve, floating } from "./domains.js";
import { Error, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { signedInteger } from "./numbers.js";

import type { EvaluationFault, ArithmeticPolicy as ArithmeticName } from "../../platform/vocabulary.js";

class Fault implements ImplicitlyCopyable {
    readonly label: EvaluationFault;
    // What `error.message` gives.
    readonly text: string;

    constructor(label: EvaluationFault, text: string) {
        this.label = label;
        this.text = text;
    }
}

export type { Fault };

export const faultZeroDivisor = new Fault("ZeroDivisor", "Division by zero");
export const faultShiftRange = new Fault("ShiftRange", "The shift count is out of range");
export const faultConversionRange = new Fault("ConversionRange", "The value does not fit the type");
export const faultBounds = new Fault("Bounds", "The index is out of range");
export const faultOrder = new Fault("Order", "The end is before the start");
// The program gives the text.
export const faultThrow = new Fault("Throw", "");
// No evaluation takes a lock or asks a match, so only a backend uses these two.

export function arithmeticFault(operator: NumericOperator, domain: NumericDomain | null): Fault | null {
    if (domain !== null && floating(domain)) {
        return null;
    }
    if (operator.same(opDivide) || operator.same(opRemainder)) {
        return faultZeroDivisor;
    }
    return shift(operator) ? faultShiftRange : null;
}

class ArithmeticPolicy implements ImplicitlyCopyable {
    readonly label: ArithmeticName;

    constructor(label: ArithmeticName) {
        this.label = label;
    }
    same(other: ArithmeticPolicy): boolean {
        return this.label === other.label;
    }
}

export type { ArithmeticPolicy };

export const modeExact = new ArithmeticPolicy("Exact");
export const modeTarget = new ArithmeticPolicy("Target");
export const modeWrapping = new ArithmeticPolicy("Wrapping");
export const modeIEEE = new ArithmeticPolicy("IEEE");

export function policy(operator: NumericOperator, domain: NumericDomain): ArithmeticPolicy {
    if (floating(domain)) {
        return modeIEEE;
    }
    if (
        operator.same(opNegate) ||
        operator.same(opAdd) ||
        operator.same(opSubtract) ||
        operator.same(opMultiply) ||
        operator.same(opPower)
    ) {
        return modeTarget;
    }
    if (operator.same(opDivide) || operator.same(opRemainder) || operator.same(opShiftLeft)) {
        return modeWrapping;
    }
    return modeExact;
}

export function maskedIndex(
    operator: NumericOperator,
    domain: NumericDomain,
    left: uint32 | null,
    right: uint32 | null,
    size: uint32,
): boolean {
    return (
        operator.same(opBitAnd) &&
        domain.same(domainUInt32) &&
        ((left !== null && left < size) || (right !== null && right < size))
    );
}

export class StringJoin implements ImplicitlyCopyable {}
export type PrimitiveWitness = NumericOperation | StringJoin;

export class NumericOperation implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy) {
        this.operator = operator;
        this.domain = domain;
        this.policy = policy;
    }

    static wrapping(declaration: WrappingOperator, domain: NumericDomain): NumericOperation {
        if (floating(domain)) {
            throw new Error("Expected an integer domain");
        }
        return new NumericOperation(declaration.operator, domain, modeWrapping);
    }

    // The operation that an operator of the source means in this domain. For an unsigned type `>>>` is `>>`.
    static select(operator: NumericOperator, domain: NumericDomain): NumericOperation {
        const plain = operator.same(opShiftRightUnsigned) && !signedInteger(domain);
        return new NumericOperation(plain ? opShiftRight : operator, domain, policy(operator, domain));
    }
}

// The power of a float. Each platform has its own last digits, so the compiler does not work it out.
export function platformPower(operator: NumericOperator, domain: NumericDomain): boolean {
    return operator.same(opPower) && floating(domain);
}

export class NumericConversion implements ImplicitlyCopyable {
    readonly from: NumericDomain;
    readonly to: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(from: NumericDomain, to: NumericDomain, policy: ArithmeticPolicy) {
        this.from = from;
        this.to = to;
        this.policy = policy;
    }
}

// The conversion that `D(x)` selects.
export function convertingTo(from: NumericDomain, to: NumericDomain): NumericConversion {
    const rule = conversionRule(from, to);
    const policy = rule.same(convertIntegerModulo) ? modeWrapping : rule.same(convertPreserve) ? modeExact : modeIEEE;
    return new NumericConversion(from, to, policy);
}

class Relation implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: Relation): boolean {
        return this.label === other.label;
    }
}

class PlainSubject implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: PlainSubject): boolean {
        return this.label === other.label;
    }
}

export type { PlainSubject, Relation };

export const relationEqual = new Relation("equal");
export const relationNotEqual = new Relation("not equal");
export const relationLess = new Relation("less");
export const relationLessEqual = new Relation("less or equal");
export const relationGreater = new Relation("greater");
export const relationGreaterEqual = new Relation("greater or equal");

export const compareTruth = new PlainSubject("truth");
export const compareText = new PlainSubject("text");
// Two loans of the same object.
export const compareIdentity = new PlainSubject("identity");
// The proved equality primitive of a described external value.
export const compareExternal = new PlainSubject("external value");

export type CompareSubject = NumericDomain | PlainSubject;

// The operator of an order. Equality has none.
export function orderOf(relation: Relation): NumericOperator {
    if (relation.same(relationLess)) {
        return opLess;
    }
    if (relation.same(relationLessEqual)) {
        return opLessEqual;
    }
    if (relation.same(relationGreater)) {
        return opGreater;
    }
    if (relation.same(relationGreaterEqual)) {
        return opGreaterEqual;
    }
    throw new Error("Expected an order");
}
