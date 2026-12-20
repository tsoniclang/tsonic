import type { NumericKind } from "../model/core.js";
import type { int32, uint32 } from "../platform/core.js";
import { Magnitude } from "../platform/magnitude.js";
import type { Literal } from "./literals.js";

const one = Magnitude.of(1);

export class NumericBits {
    readonly high: uint32;
    readonly low: uint32;

    constructor(magnitude: Magnitude) {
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

function binaryExponent(numerator: Magnitude, denominator: Magnitude): int32 {
    const difference: int32 = numerator.bits() - denominator.bits();
    const comparison = difference < 0 ? numerator.shift(-difference).compare(denominator)
        : numerator.compare(denominator.shift(difference));
    return comparison < 0 ? difference - 1 : difference;
}

function roundEven(value: Literal, shift: int32): Magnitude {
    const above = shift > 0 ? value.numerator.shift(shift) : value.numerator;
    const below = shift < 0 ? value.denominator.shift(-shift) : value.denominator;
    const base = above.quotient(below);
    const midpoint = above.remainder(below).shift(1).compare(below);
    if (midpoint > 0 || (midpoint === 0 && (value.sticky || (base.low() & 1) !== 0))) return base.add(one);
    return base;
}

function floatBits(value: Literal, negative: boolean, width: uint32): NumericBits | null {
    const fraction: int32 = width === 32 ? 23 : 52;
    const bias: int32 = width === 32 ? 127 : 1023;
    const sign = negative ? one.shift(width - 1) : Magnitude.of(0);
    if (value.numerator.bits() === 0) return new NumericBits(sign);
    const exponent = binaryExponent(value.numerator, value.denominator);
    if (exponent > bias) return null;
    const normal = exponent < 1 - bias ? 1 - bias : exponent;
    const significand = roundEven(value, fraction - normal);
    const offset = Magnitude.of(normal + bias - 1).shift(fraction);
    const bits = offset.add(significand);
    if (bits.compare(Magnitude.of(2 * bias + 1).shift(fraction)) >= 0) return null;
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
