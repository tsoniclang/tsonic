import { domainFloat32, type NumericDomain } from "../model/type-kinds.js";
import { floating } from "../model/core.js";
import { type ArithmeticPolicy, type Fault, faultOverflow, faultConversionRange, faultShiftRange,
    faultZeroDivisor, faultBounds, modeChecked } from "../model/operators.js";
import { type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRight, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement } from "../syntax/operators.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, type float64, type mut } from "../platform/core.js";
import { createFloatCodec, type FloatCodec, packFloat, unpackFloat } from "../platform/ieee.js";
import { addWide, andWide, compareWide, invertWide, multiplyWide, negateWide, orWide, quotientWide,
    remainderWide, shiftLeftWide, shiftRightWide, signedWide, subtractWide, truncateWide, unsignedWide,
    type Wide, wideBits, wideInteger, wideWord, xorWide } from "../platform/wide.js";
import { floatBits, signedInteger, widthOf } from "./numbers.js";

function integer(bits: NumericBits, domain: NumericDomain): Wide {
    return signedInteger(domain) ? signedWide(wideInteger(bits), widthOf(domain)) : wideInteger(bits);
}

function store(value: Wide, domain: NumericDomain, checked: boolean): NumericBits | null {
    const width = widthOf(domain);
    const raw = unsignedWide(value, width);
    if (checked) {
        const order = signedInteger(domain) ? compareWide(value, signedWide(raw, width)) : compareWide(value, raw);
        if (order !== 0) return null;
    }
    return wideBits(raw);
}

function floatOperation(operator: NumericOperator, left: float64, right: float64): float64 {
    if (operator.same(opPositive)) return left;
    if (operator.same(opNegate)) return -left;
    if (operator.same(opAdd)) return left + right;
    if (operator.same(opSubtract)) return left - right;
    if (operator.same(opMultiply)) return left * right;
    if (operator.same(opDivide)) return left / right;
    if (operator.same(opRemainder)) return left % right;
    throw new Error("Non-floating operation");
}

// Reused for one completed step at a time. The evaluator drains any fault
// before it can enter another calculation, a handler or nested evaluation.
export class Calculation {
    private codec: FloatCodec;
    private fault: Fault | null;

    constructor() {
        this.codec = createFloatCodec();
        this.fault = null;
    }

    takeFault(this: mut<Calculation>): Fault | null {
        const fault = this.fault;
        this.fault = null;
        return fault;
    }

    private fail(this: mut<Calculation>, fault: Fault): null {
        if (this.fault !== null) throw new Error("Unobserved calculation fault");
        this.fault = fault;
        return null;
    }

    bounds(this: mut<Calculation>): null { return this.fail(faultBounds); }

    convert(this: mut<Calculation>, bits: NumericBits, source: NumericDomain, destination: NumericDomain,
        mode: ArithmeticPolicy): NumericBits | null {
        if (source.same(destination)) return bits;
        if (floating(source)) {
            const value = unpackFloat(this.codec, bits, source.same(domainFloat32));
            if (floating(destination)) return packFloat(this.codec, value, destination.same(domainFloat32));
            const truncated = truncateWide(value);
            if (truncated === null) return this.fail(faultConversionRange);
            return store(truncated, destination, true) ?? this.fail(faultConversionRange);
        }
        const value = integer(bits, source);
        if (!floating(destination)) return store(value, destination, mode.same(modeChecked)) ?? this.fail(faultOverflow);
        const width = widthOf(destination);
        const result = compareWide(value, wideWord(0)) < 0 ? floatBits(negateWide(value), wideWord(1), false, true, width)
            : floatBits(value, wideWord(1), false, false, width);
        if (result === null) throw new Error("Fixed integer exceeds float range");
        return result;
    }

    equal(this: mut<Calculation>, left: NumericBits, right: NumericBits, domain: NumericDomain): boolean {
        if (!floating(domain)) return left.high === right.high && left.low === right.low;
        const single = domain.same(domainFloat32);
        const first = unpackFloat(this.codec, left, single);
        return first === unpackFloat(this.codec, right, single);
    }

    compare(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain,
        first: NumericBits, second: NumericBits): boolean {
        if (floating(domain)) {
            const single = domain.same(domainFloat32);
            const left = unpackFloat(this.codec, first, single);
            const right = unpackFloat(this.codec, second, single);
            if (operator.same(opLess)) return left < right;
            if (operator.same(opLessEqual)) return left <= right;
            if (operator.same(opGreater)) return left > right;
            if (operator.same(opGreaterEqual)) return left >= right;
        } else {
            const order = compareWide(integer(first, domain), integer(second, domain));
            if (operator.same(opLess)) return order < 0;
            if (operator.same(opLessEqual)) return order <= 0;
            if (operator.same(opGreater)) return order > 0;
            if (operator.same(opGreaterEqual)) return order >= 0;
        }
        throw new Error("Expected comparison");
    }

    private integerOperation(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain,
        first: NumericBits, second: NumericBits | null): Wide | null {
        if (operator.same(opPositive)) return integer(first, domain);
        const left = integer(first, domain);
        if (operator.same(opNegate)) return negateWide(left);
        if (operator.same(opComplement)) return invertWide(left);
        if (second === null) throw new Error("Missing binary operand");
        if (operator.same(opShiftLeft) || operator.same(opShiftRight)) {
            if (second.low >= widthOf(domain)) return this.fail(faultShiftRange);
            return operator.same(opShiftLeft) ? shiftLeftWide(left, second.low) : shiftRightWide(left, second.low);
        }
        const right = integer(second, domain);
        if (operator.same(opAdd)) return addWide(left, right);
        if (operator.same(opSubtract)) return subtractWide(left, right);
        if (operator.same(opMultiply)) return multiplyWide(left, right);
        if (operator.same(opDivide) || operator.same(opRemainder)) {
            if (compareWide(right, wideWord(0)) === 0) return this.fail(faultZeroDivisor);
            return operator.same(opDivide) ? quotientWide(left, right) : remainderWide(left, right);
        }
        if (operator.same(opBitAnd)) return andWide(left, right);
        if (operator.same(opBitOr)) return orWide(left, right);
        if (operator.same(opBitXor)) return xorWide(left, right);
        throw new Error("Expected integer operation");
    }

    calculate(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain, mode: ArithmeticPolicy,
        first: NumericBits, second: NumericBits | null): NumericBits | null {
        if (floating(domain)) {
            const single = domain.same(domainFloat32);
            const left = unpackFloat(this.codec, first, single);
            const right: float64 = second === null ? 0 : unpackFloat(this.codec, second, single);
            return packFloat(this.codec, floatOperation(operator, left, right), single);
        }
        const result = this.integerOperation(operator, domain, first, second);
        if (result === null) return null;
        return store(result, domain, mode.same(modeChecked)) ?? this.fail(faultOverflow);
    }
}
