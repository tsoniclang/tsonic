import { Error, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import { constantScalar, constantValue, publishedConstant, truth, type ConstantValue, type RuntimeValue, type Scalar } from "../types/value.js";

export class Fact implements ImplicitlyCopyable {
    readonly value: ConstantValue | null;
    readonly failed: boolean;

    private constructor(value: ConstantValue | null, failed: boolean) {
        this.value = value;
        this.failed = failed;
    }

    static inconclusive(failed: boolean): Fact { return new Fact(null, failed); }

    static completed(value: RuntimeValue | null): Fact | null {
        if (value === null) return null;
        const constant = constantValue(value);
        if (constant === null) throw new Error("Live value in constant cache");
        return new Fact(publishedConstant(constant), false);
    }

    dynamic(): boolean { return !this.failed && this.value === null; }
}

export const dynamicFact = Fact.inconclusive(false);
export const failedFact = Fact.inconclusive(true);

export const answer: uint32 = 0;
export const eligibleOnly: uint32 = 1;
export const requester: uint32 = 2;
export const attempted: uint32 = 3;
export const deferred: uint32 = 4;

export class Operand implements ImplicitlyCopyable {
    readonly value: Scalar | null;

    constructor(value: Scalar | null) {
        this.value = value;
    }

    number(): Scalar | null {
        if (this.value !== null && !this.value.kind.numeric()) throw new Error("Expected numeric operand");
        return this.value;
    }
}

const unknownOperand = new Operand(null);
const trueOperand = new Operand(truth(true));
const falseOperand = new Operand(truth(false));

export function operandOf(fact: Fact): Operand {
    if (fact.value === null) return unknownOperand;
    const value = constantScalar(fact.value);
    if (value === null) return unknownOperand;
    if (value.kind.numeric()) return new Operand(value);
    const test = value.booleanValue();
    return test === null ? unknownOperand : test ? trueOperand : falseOperand;
}
