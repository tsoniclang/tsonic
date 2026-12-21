import { NumericBits } from "../platform/bits.js";
import { unreachable, type NumericKind } from "../model/core.js";
import type { uint32 } from "../platform/core.js";
import { addWide, compareWide, lowWord, quotientWide, remainderWide, shiftLeftWide, subtractWide,
    type Wide, wideBits, wideLength, wideWord } from "../platform/wide.js";
import type { Literal } from "./literals.js";

export function widthOf(domain: NumericKind): uint32 {
    if (domain === "Int8" || domain === "UInt8") return 8;
    if (domain === "Int16" || domain === "UInt16") return 16;
    if (domain === "Int32" || domain === "UInt32" || domain === "Float32") return 32;
    if (domain === "Int64" || domain === "UInt64" || domain === "Float64") return 64;
    return unreachable(domain);
}

export function signedInteger(domain: NumericKind): boolean {
    return domain === "Int8" || domain === "Int16" || domain === "Int32" || domain === "Int64";
}

function biasedExponent(numerator: Wide, denominator: Wide, numeratorBits: uint32, bias: uint32): uint32 {
    const denominatorBits = wideLength(denominator);
    if (numeratorBits + bias <= denominatorBits + 1) return 1;
    const upper = numeratorBits + bias - denominatorBits;
    const comparison = numeratorBits < denominatorBits
        ? compareWide(shiftLeftWide(numerator, denominatorBits - numeratorBits), denominator)
        : compareWide(numerator, shiftLeftWide(denominator, numeratorBits - denominatorBits));
    return comparison < 0 ? upper - 1 : upper;
}

function roundEven(above: Wide, below: Wide, sticky: boolean, offset: Wide): Wide {
    const base = quotientWide(above, below);
    const midpoint = compareWide(shiftLeftWide(remainderWide(above, below), 1), below);
    if (midpoint > 0 || (midpoint === 0 && (sticky || (lowWord(base) & 1) !== 0))) {
        return addWide(offset, addWide(base, wideWord(1)));
    }
    return addWide(offset, base);
}

export function floatBits(numerator: Wide, denominator: Wide, sticky: boolean, negative: boolean, width: uint32): NumericBits | null {
    const fraction: uint32 = width === 32 ? 23 : 52;
    const bias: uint32 = width === 32 ? 127 : 1023;
    const sign = negative ? shiftLeftWide(wideWord(1), width - 1) : wideWord(0);
    const numeratorBits = wideLength(numerator);
    if (numeratorBits === 0) return wideBits(sign);
    const exponent = biasedExponent(numerator, denominator, numeratorBits, bias);
    if (exponent > 2 * bias) return null;
    const scale = fraction + bias;
    const offset = shiftLeftWide(wideWord(exponent - 1), fraction);
    const bits = scale > exponent ? roundEven(shiftLeftWide(numerator, scale - exponent), denominator, sticky, offset)
        : scale < exponent ? roundEven(numerator, shiftLeftWide(denominator, exponent - scale), sticky, offset)
        : roundEven(numerator, denominator, sticky, offset);
    if (compareWide(bits, shiftLeftWide(wideWord(2 * bias + 1), fraction)) >= 0) return null;
    return wideBits(addWide(sign, bits));
}

export function encodeLiteral(value: Literal, negative: boolean, domain: NumericKind): NumericBits | null {
    const width = widthOf(domain);
    if (domain === "Float32" || domain === "Float64") {
        return floatBits(value.numerator, value.denominator, value.sticky, negative, width);
    }
    if (value.floating) return null;
    const signed = signedInteger(domain);
    const limit = shiftLeftWide(wideWord(1), signed ? width - 1 : width);
    if (negative && wideLength(value.numerator) !== 0) {
        if (!signed || compareWide(value.numerator, limit) > 0) return null;
        return wideBits(subtractWide(shiftLeftWide(wideWord(1), width), value.numerator));
    }
    return compareWide(value.numerator, limit) < 0 ? wideBits(value.numerator) : null;
}
