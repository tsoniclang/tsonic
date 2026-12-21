import type { NumericKind } from "../model/core.js";
import type { uint32 } from "../platform/core.js";
import { Wide } from "../platform/wide.js";
import type { Literal } from "./literals.js";

const one = Wide.of(1);

export class NumericBits {
    readonly kind: "Number" = "Number";
    readonly high: uint32;
    readonly low: uint32;

    constructor(magnitude: Wide) {
        this.high = magnitude.high();
        this.low = magnitude.low();
    }
}

export function widthOf(domain: NumericKind): uint32 {
    switch (domain) {
        case "Int8":
        case "UInt8": return 8;
        case "Int16":
        case "UInt16": return 16;
        case "Int32":
        case "UInt32":
        case "Float32": return 32;
        case "Int64":
        case "UInt64":
        case "Float64": return 64;
    }
}

export function signedInteger(domain: NumericKind): boolean {
    return domain === "Int8" || domain === "Int16" || domain === "Int32" || domain === "Int64";
}

function biasedExponent(value: Literal, numeratorBits: uint32, bias: uint32): uint32 {
    const denominatorBits = value.denominator.bits();
    if (numeratorBits + bias <= denominatorBits + 1) return 1;
    const upper = numeratorBits + bias - denominatorBits;
    const comparison = numeratorBits < denominatorBits
        ? value.numerator.shift(denominatorBits - numeratorBits).compare(value.denominator)
        : value.numerator.compare(value.denominator.shift(numeratorBits - denominatorBits));
    return comparison < 0 ? upper - 1 : upper;
}

function roundEven(value: Literal, exponent: uint32, scale: uint32): Wide {
    const above = scale > exponent ? value.numerator.shift(scale - exponent) : value.numerator;
    const below = scale < exponent ? value.denominator.shift(exponent - scale) : value.denominator;
    const base = above.quotient(below);
    const midpoint = above.remainder(below).shift(1).compare(below);
    if (midpoint > 0 || (midpoint === 0 && (value.sticky || (base.low() & 1) !== 0))) return base.add(one);
    return base;
}

function floatBits(value: Literal, negative: boolean, width: uint32): NumericBits | null {
    const fraction: uint32 = width === 32 ? 23 : 52;
    const bias: uint32 = width === 32 ? 127 : 1023;
    const sign = negative ? one.shift(width - 1) : Wide.of(0);
    const numeratorBits = value.numerator.bits();
    if (numeratorBits === 0) return new NumericBits(sign);
    const exponent = biasedExponent(value, numeratorBits, bias);
    if (exponent > 2 * bias) return null;
    const significand = roundEven(value, exponent, fraction + bias);
    const offset = Wide.of(exponent - 1).shift(fraction);
    const bits = offset.add(significand);
    if (bits.compare(Wide.of(2 * bias + 1).shift(fraction)) >= 0) return null;
    return new NumericBits(sign.add(bits));
}

export function encodeLiteral(value: Literal, negative: boolean, domain: NumericKind): NumericBits | null {
    const width = widthOf(domain);
    if (domain === "Float32" || domain === "Float64") return floatBits(value, negative, width);
    if (value.form !== "Integer") return null;
    const magnitude = value.numerator;
    const signed = signedInteger(domain);
    const limit = one.shift(signed ? width - 1 : width);
    if (negative && magnitude.bits() !== 0) {
        if (!signed || magnitude.compare(limit) > 0) return null;
        return new NumericBits(one.shift(width).subtract(magnitude));
    }
    return magnitude.compare(limit) < 0 ? new NumericBits(magnitude) : null;
}
