import { domainBFloat16, domainFloat16, domainFloat32, type NumericDomain } from "../../names/declarations/standard.js";
import { floating } from "./domains.js";
import { type ArithmeticPolicy, type Fault, faultOverflow, faultConversionRange, faultShiftRange,
    faultZeroDivisor, faultBounds, modeChecked } from "./operators.js";
import { type NumericOperator, opAdd, opSubtract, opMultiply, opDivide, opRemainder, opPower, opBitAnd, opBitOr,
    opBitXor, opShiftLeft, opShiftRightUnsigned, opLess, opLessEqual, opGreater, opGreaterEqual, opPositive, opNegate,
    opComplement, shift } from "../../syntax/tokens/operators.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, type float64, type mut, type uint32 } from "../../platform/core.js";
import { createFloatCodec, type FloatCodec, packFloat, unpackFloat } from "../../platform/ieee.js";
import { addWide, andWide, compareWide, invertWide, multiplyWide, negateWide, orWide, quotientWide,
    remainderWide, shiftLeftWide, shiftRightWide, signedWide, subtractWide, truncateWide, unsignedWide,
    type Wide, wideBits, wideInteger, wideWord, xorWide } from "../../platform/wide.js";
import { floatBits, narrow16, signedInteger, widen16, widthOf } from "./numbers.js";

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

    private read(this: mut<Calculation>, bits: NumericBits, domain: NumericDomain): float64 {
        if (widthOf(domain) === 16) return unpackFloat(this.codec, widen16(bits, domain), true);
        return unpackFloat(this.codec, bits, domain.same(domainFloat32));
    }

    private rounded(this: mut<Calculation>, value: float64, domain: NumericDomain): NumericBits {
        const bits = packFloat(this.codec, value, domain.same(domainFloat32));
        return widthOf(domain) === 16 ? narrow16(bits, domain) : bits;
    }

    convert(this: mut<Calculation>, bits: NumericBits, source: NumericDomain, destination: NumericDomain,
        mode: ArithmeticPolicy): NumericBits | null {
        if (source.same(destination)) return bits;
        if (floating(source)) {
            const value = this.read(bits, source);
            if (floating(destination)) return this.rounded(value, destination);
            const truncated = truncateWide(value);
            if (truncated === null) return this.fail(faultConversionRange);
            return store(truncated, destination, true) ?? this.fail(faultConversionRange);
        }
        const value = integer(bits, source);
        if (!floating(destination)) return store(value, destination, mode.same(modeChecked)) ?? this.fail(faultOverflow);
        const negative = compareWide(value, wideWord(0)) < 0;
        const result = floatBits(negative ? negateWide(value) : value, wideWord(1), false, negative, destination);
        if (result !== null) return result;
        if (destination.same(domainFloat16)) return new NumericBits(0, 0, 0, negative ? 0xfc00 : 0x7c00);
        if (destination.same(domainBFloat16)) return new NumericBits(0, 0, 0, negative ? 0xff80 : 0x7f80);
        if (destination.same(domainFloat32)) return new NumericBits(0, 0, 0, negative ? 0xff80_0000 : 0x7f80_0000);
        throw new Error("Fixed integer exceeds float64 range");
    }

    equal(this: mut<Calculation>, left: NumericBits, right: NumericBits, domain: NumericDomain): boolean {
        if (!floating(domain)) return left.same(right);
        const first = this.read(left, domain);
        return first === this.read(right, domain);
    }

    compare(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain,
        first: NumericBits, second: NumericBits): boolean {
        if (floating(domain)) {
            const left = this.read(first, domain);
            const right = this.read(second, domain);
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
        if (shift(operator)) {
            if (second.word3 >= widthOf(domain)) return this.fail(faultShiftRange);
            if (operator.same(opShiftRightUnsigned)) return shiftRightWide(wideInteger(first), second.word3);
            return operator.same(opShiftLeft) ? shiftLeftWide(left, second.word3) : shiftRightWide(left, second.word3);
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

    // Multiplies as often as the exponent has bits. A factor that does not fit makes the result too large as well, because it is
    // only formed if it is used.
    private power(this: mut<Calculation>, domain: NumericDomain, base: NumericBits, exponent: uint32, checked: boolean): NumericBits | null {
        let result: NumericBits = new NumericBits(0, 0, 0, 1);
        let factor: NumericBits = base;
        let rest = exponent;
        while (rest !== 0) {
            if ((rest & 1) !== 0) {
                const product = store(multiplyWide(integer(result, domain), integer(factor, domain)), domain, checked);
                if (product === null) return this.fail(faultOverflow);
                result = product;
            }
            rest = rest >> 1;
            if (rest === 0) break;
            const square = store(multiplyWide(integer(factor, domain), integer(factor, domain)), domain, checked);
            if (square === null) return this.fail(faultOverflow);
            factor = square;
        }
        return result;
    }

    calculate(this: mut<Calculation>, operator: NumericOperator, domain: NumericDomain, mode: ArithmeticPolicy,
        first: NumericBits, second: NumericBits | null): NumericBits | null {
        if (floating(domain)) {
            const left = this.read(first, domain);
            const right: float64 = second === null ? 0 : this.read(second, domain);
            return this.rounded(floatOperation(operator, left, right), domain);
        }
        if (operator.same(opPower) && second !== null) return this.power(domain, first, second.word3, mode.same(modeChecked));
        const result = this.integerOperation(operator, domain, first, second);
        if (result === null) return null;
        const check = mode.same(modeChecked) && !operator.same(opShiftRightUnsigned) && !operator.same(opComplement);
        return store(result, domain, check) ?? this.fail(faultOverflow);
    }
}
