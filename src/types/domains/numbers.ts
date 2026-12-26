import { numberEnd } from "../../base/text/digits.js";
import type { SourceText } from "../../platform/text.js";
import { floating } from "./domains.js";
import { domainFloat16, domainBFloat16, domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64, domainInt8, domainUInt16, domainUInt32,
    domainUInt64, domainUInt8, type NumericDomain } from "../../names/declarations/standard.js";
import { NumericBits } from "../../platform/bits.js";
import { Error, type uint32 } from "../../platform/core.js";
import { addWide, compareWide, lowWord, quotientWide, remainderWide, shiftLeftWide, subtractWide,
    type Wide, wideBits, wideLength, wideWord } from "../../platform/wide.js";
import { Literal, readLiteral } from "./literals.js";

export function widthOf(domain: NumericDomain): uint32 {
    if (domain.same(domainInt8) || domain.same(domainUInt8)) return 8;
    if (domain.same(domainInt16) || domain.same(domainUInt16) || domain.same(domainFloat16) || domain.same(domainBFloat16)) return 16;
    if (domain.same(domainInt32) || domain.same(domainUInt32) || domain.same(domainFloat32)) return 32;
    if (domain.same(domainInt64) || domain.same(domainUInt64) || domain.same(domainFloat64)) return 64;
    throw new Error("Missing numeric width");
}

export function signedInteger(domain: NumericDomain): boolean {
    return domain.same(domainInt8) || domain.same(domainInt16) || domain.same(domainInt32) || domain.same(domainInt64);
}

// Whether every number of the first integer type is one of the second.
export function within(from: NumericDomain, to: NumericDomain): boolean {
    if (signedInteger(from) === signedInteger(to)) return widthOf(from) <= widthOf(to);
    return signedInteger(to) && widthOf(from) < widthOf(to);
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

export function encodeLiteral(value: Literal, negative: boolean, domain: NumericDomain): NumericBits | null {
    const width = widthOf(domain);
    if (domain.same(domainFloat32) || domain.same(domainFloat64)) {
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

// The number that the whole text means, or null.
export function numberIn(source: SourceText, domain: NumericDomain): NumericBits | null {
    const negative = source.hasScalar(0, 0x2d);
    let begin: uint32 = negative || source.hasScalar(0, 0x2b) ? 1 : 0;
    const real = floating(domain);
    const end = numberEnd(source, begin, real);
    if (end === null || end !== source.length) return null;
    // A zero in front of other digits would name another base.
    while (!real && begin + 1 < end && source.hasScalar(begin, 0x30)) begin += 1;
    let value = new Literal(real);
    return readLiteral(value, source, begin, end) ? encodeLiteral(value, negative, domain) : null;
}
