import { floating, type NumericKind } from "../model/core.js";
import type { ArithmeticPolicy, NumericFault, NumericOperator } from "../model/operators.js";
import type { NumericBits } from "../platform/bits.js";
import { Error, type float64, type mut } from "../platform/core.js";
import { type FloatCodec, packFloat, unpackFloat } from "../platform/ieee.js";
import { Wide } from "../platform/wide.js";
import { Literal } from "./literals.js";
import { encodeLiteral, reducedBits, signedInteger, widthOf } from "./numbers.js";

const zero = Wide.of(0);
const one = Wide.of(1);

function integer(bits: NumericBits, domain: NumericKind): Wide {
    const value = Wide.words(bits.high, bits.low);
    return signedInteger(domain) ? value.signed(widthOf(domain)) : value;
}

function store(value: Wide, domain: NumericKind, checked: boolean): NumericBits | "Overflow" {
    const width = widthOf(domain);
    const raw = value.unsigned(width);
    if (checked && value.compare(signedInteger(domain) ? raw.signed(width) : raw) !== 0) return "Overflow";
    return reducedBits(raw);
}

export function convert(bits: NumericBits, source: NumericKind, destination: NumericKind,
    mode: ArithmeticPolicy, codec: mut<FloatCodec>): NumericBits | NumericFault {
    if (source === destination) return bits;
    if (floating(source)) {
        const value = unpackFloat(codec, bits, source === "Float32");
        if (floating(destination)) return packFloat(codec, value, destination === "Float32");
        const truncated = Wide.truncate(value);
        if (truncated === null) return "ConversionRange";
        const encoded = store(truncated, destination, true);
        return encoded === "Overflow" ? "ConversionRange" : encoded;
    }
    const value = integer(bits, source);
    if (!floating(destination)) return store(value, destination, mode === "Checked");
    const negative = value.compare(zero) < 0;
    const exact = new Literal("Integer", negative ? value.negate() : value, one, false);
    const result = encodeLiteral(exact, negative, destination);
    if (result === null) throw new Error("Fixed integer exceeds float range");
    return result;
}

export function equalNumbers(left: NumericBits, right: NumericBits, domain: NumericKind, codec: mut<FloatCodec>): boolean {
    if (!floating(domain)) return left.high === right.high && left.low === right.low;
    const single = domain === "Float32";
    return unpackFloat(codec, left, single) === unpackFloat(codec, right, single);
}

function floatOperation(operator: NumericOperator, left: float64, right: float64): float64 | boolean {
    switch (operator) {
        case "Positive": return left;
        case "Negate": return -left;
        case "Add": return left + right;
        case "Subtract": return left - right;
        case "Multiply": return left * right;
        case "Divide": return left / right;
        case "Remainder": return left % right;
        case "Less": return left < right;
        case "LessEqual": return left <= right;
        case "Greater": return left > right;
        case "GreaterEqual": return left >= right;
        default: throw new Error("Non-floating operation");
    }
}

function integerOperation(operator: NumericOperator, domain: NumericKind, first: NumericBits, second: NumericBits | null):
    Wide | boolean | NumericFault {
    const left = integer(first, domain);
    if (operator === "Positive") return left;
    if (operator === "Negate") return left.negate();
    if (operator === "Complement") return left.invert();
    if (second === null) throw new Error("Missing binary operand");
    if (operator === "ShiftLeft" || operator === "ShiftRight") {
        if (second.low >= widthOf(domain)) return "ShiftRange";
        return operator === "ShiftLeft" ? left.shift(second.low) : left.right(second.low);
    }
    const right = integer(second, domain);
    switch (operator) {
        case "Add": return left.add(right);
        case "Subtract": return left.subtract(right);
        case "Multiply": return left.multiply(right);
        case "Divide": return right.compare(zero) === 0 ? "ZeroDivisor" : left.quotient(right);
        case "Remainder": return right.compare(zero) === 0 ? "ZeroDivisor" : left.remainder(right);
        case "BitAnd": return left.and(right);
        case "BitOr": return left.or(right);
        case "BitXor": return left.xor(right);
        case "Less": return left.compare(right) < 0;
        case "LessEqual": return left.compare(right) <= 0;
        case "Greater": return left.compare(right) > 0;
        case "GreaterEqual": return left.compare(right) >= 0;
    }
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
