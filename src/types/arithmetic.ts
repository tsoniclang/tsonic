import { unreachable, floating, type NumericKind } from "../model/core.js";
import type { ArithmeticPolicy, NumericFault, NumericOperator } from "../model/operators.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, type float64, type mut } from "../platform/core.js";
import { type FloatCodec, packFloat, unpackFloat } from "../platform/ieee.js";
import { addWide, andWide, compareWide, invertWide, multiplyWide, negateWide, orWide, quotientWide,
    remainderWide, shiftLeftWide, shiftRightWide, signedWide, subtractWide, truncateWide, unsignedWide,
    type Wide, wideBits, wideInteger, wideWord, xorWide } from "../platform/wide.js";
import { floatBits, signedInteger, widthOf } from "./numbers.js";

function integer(bits: NumericBits, domain: NumericKind): Wide {
    return signedInteger(domain) ? signedWide(wideInteger(bits), widthOf(domain)) : wideInteger(bits);
}

function store(value: Wide, domain: NumericKind, checked: boolean): NumericBits | "Overflow" {
    const width = widthOf(domain);
    const raw = unsignedWide(value, width);
    if (checked) {
        const order = signedInteger(domain) ? compareWide(value, signedWide(raw, width)) : compareWide(value, raw);
        if (order !== 0) return "Overflow";
    }
    return wideBits(raw);
}

export function convert(bits: NumericBits, source: NumericKind, destination: NumericKind,
    mode: ArithmeticPolicy, codec: mut<FloatCodec>): NumericBits | NumericFault {
    if (source === destination) return bits;
    if (floating(source)) {
        const value = unpackFloat(codec, bits, source === "Float32");
        if (floating(destination)) return packFloat(codec, value, destination === "Float32");
        const truncated = truncateWide(value);
        if (truncated === null) return "ConversionRange";
        const encoded = store(truncated, destination, true);
        return encoded === "Overflow" ? "ConversionRange" : encoded;
    }
    const value = integer(bits, source);
    if (!floating(destination)) return store(value, destination, mode === "Checked");
    const width = widthOf(destination);
    const result = compareWide(value, wideWord(0)) < 0 ? floatBits(negateWide(value), wideWord(1), false, true, width)
        : floatBits(value, wideWord(1), false, false, width);
    if (result === null) throw new Error("Fixed integer exceeds float range");
    return result;
}

export function equalNumbers(left: NumericBits, right: NumericBits, domain: NumericKind, codec: mut<FloatCodec>): boolean {
    if (!floating(domain)) return left.high === right.high && left.low === right.low;
    const single = domain === "Float32";
    return unpackFloat(codec, left, single) === unpackFloat(codec, right, single);
}

function floatOperation(operator: NumericOperator, left: float64, right: float64): float64 | boolean {
    if (operator === "Positive") return left;
    if (operator === "Negate") return -left;
    if (operator === "Add") return left + right;
    if (operator === "Subtract") return left - right;
    if (operator === "Multiply") return left * right;
    if (operator === "Divide") return left / right;
    if (operator === "Remainder") return left % right;
    if (operator === "Less") return left < right;
    if (operator === "LessEqual") return left <= right;
    if (operator === "Greater") return left > right;
    if (operator === "GreaterEqual") return left >= right;
    throw new Error("Non-floating operation");
}

function integerOperation(operator: NumericOperator, domain: NumericKind, first: NumericBits, second: NumericBits | null):
    Wide | boolean | NumericFault {
    if (operator === "Positive") return integer(first, domain);
    const left = integer(first, domain);
    if (operator === "Negate") return negateWide(left);
    if (operator === "Complement") return invertWide(left);
    if (second === null) throw new Error("Missing binary operand");
    if (operator === "ShiftLeft" || operator === "ShiftRight") {
        if (second.low >= widthOf(domain)) return "ShiftRange";
        return operator === "ShiftLeft" ? shiftLeftWide(left, second.low) : shiftRightWide(left, second.low);
    }
    const right = integer(second, domain);
    if (operator === "Add") return addWide(left, right);
    if (operator === "Subtract") return subtractWide(left, right);
    if (operator === "Multiply") return multiplyWide(left, right);
    if (operator === "Divide") return compareWide(right, wideWord(0)) === 0 ? "ZeroDivisor" : quotientWide(left, right);
    if (operator === "Remainder") return compareWide(right, wideWord(0)) === 0 ? "ZeroDivisor" : remainderWide(left, right);
    if (operator === "BitAnd") return andWide(left, right);
    if (operator === "BitOr") return orWide(left, right);
    if (operator === "BitXor") return xorWide(left, right);
    if (operator === "Less") return compareWide(left, right) < 0;
    if (operator === "LessEqual") return compareWide(left, right) <= 0;
    if (operator === "Greater") return compareWide(left, right) > 0;
    if (operator === "GreaterEqual") return compareWide(left, right) >= 0;
    return unreachable(operator);
}

export function calculate(operator: NumericOperator, domain: NumericKind, mode: ArithmeticPolicy, first: NumericBits,
    second: NumericBits | null, codec: mut<FloatCodec>): NumericBits | boolean | NumericFault {
    if (floating(domain)) {
        const single = domain === "Float32";
        const left = unpackFloat(codec, first, single);
        const right: float64 = second === null ? 0 : unpackFloat(codec, second, single);
        const result = floatOperation(operator, left, right);
        if (result === true || result === false) return result;
        return packFloat(codec, result, single);
    }
    const result = integerOperation(operator, domain, first, second);
    if (result === true || result === false || result === "Overflow" || result === "ZeroDivisor"
        || result === "ShiftRange" || result === "ConversionRange") return result;
    return store(result, domain, mode === "Checked");
}
