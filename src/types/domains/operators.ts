import { opAdd, opDivide, opGreater, opGreaterEqual, opLess, opLessEqual,
    opMultiply, opNegate, opPower, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned, opSubtract, type NumericOperator } from "../../syntax/tokens/operators.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { conversionRule, convertIntegerModulo, convertPreserve, floating } from "./domains.js";
import { Error, is, type ImplicitlyCopyable } from "../../platform/core.js";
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

export const faultOverflow = new Fault("Overflow", "The result does not fit the type");
export const faultZeroDivisor = new Fault("ZeroDivisor", "Division by zero");
export const faultShiftRange = new Fault("ShiftRange", "The shift count is out of range");
export const faultConversionRange = new Fault("ConversionRange", "The value does not fit the type");
export const faultBounds = new Fault("Bounds", "The index is out of range");
export const faultKey = new Fault("Key", "The key is not in the map");
export const faultForeign = new Fault("Foreign", "The position belongs to another text");
export const faultOrder = new Fault("Order", "The end is before the start");
export const faultSeparator = new Fault("Separator", "The separator is empty");
// The program gives the text.
export const faultThrow = new Fault("Throw", "");
// No evaluation takes a lock or asks a match, so only a backend uses these two.
export const faultReentry = new Fault("LockReentry", "The lock is already held");
export const faultGroup = new Fault("Group", "The pattern has no such group");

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
        || operator.same(opDivide) || operator.same(opRemainder) || operator.same(opShiftLeft) || operator.same(opPower)) {
        return checked ? modeChecked : modeWrapping;
    }
    return modeExact;
}

export class NumericOperation implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly domain: NumericDomain;
    readonly policy: ArithmeticPolicy;

    constructor(operator: NumericOperator, domain: NumericDomain, policy: ArithmeticPolicy) {
        this.operator = operator;
        this.domain = domain;
        this.policy = policy;
    }

    // The operation that an operator of the source means in this domain. For an unsigned type `>>>` is `>>`.
    static select(operator: NumericOperator, domain: NumericDomain, checked: boolean): NumericOperation {
        const plain = operator.same(opShiftRightUnsigned) && !signedInteger(domain);
        return new NumericOperation(plain ? opShiftRight : operator, domain, policy(operator, domain, checked));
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
export function convertingTo(from: NumericDomain, to: NumericDomain, checked: boolean): NumericConversion {
    const rule = conversionRule(from, to);
    const policy = rule.same(convertIntegerModulo) ? (checked ? modeChecked : modeWrapping)
        : rule.same(convertPreserve) ? modeExact : modeIEEE;
    return new NumericConversion(from, to, policy);
}

class Relation implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Relation): boolean { return this.label === other.label; }
}

class PlainSubject implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: PlainSubject): boolean { return this.label === other.label; }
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

// The order of two places in equal texts. It fails if the texts are different.
export const comparePosition = new PlainSubject("position");

export type CompareSubject = NumericDomain | PlainSubject;

export function positions(subject: CompareSubject): boolean {
    return is<PlainSubject>(subject) && subject.same(comparePosition);
}

// The operator of an order. Equality has none.
export function orderOf(relation: Relation): NumericOperator {
    if (relation.same(relationLess)) return opLess;
    if (relation.same(relationLessEqual)) return opLessEqual;
    if (relation.same(relationGreater)) return opGreater;
    if (relation.same(relationGreaterEqual)) return opGreaterEqual;
    throw new Error("Expected an order");
}
