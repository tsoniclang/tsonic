import { type NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { move, type mut, type owned, type uint32 } from "../../platform/core.js";
import { type SourceText } from "../../platform/text.js";
import { appendScalar, appendText, createText, finishText, type TextPieces } from "../../platform/unicode.js";
import { addWide, compareWide, lowWord, multiplyWide, negateWide, quotientWide, remainderWide, shiftLeftWide, signedWide, type Wide,
    wideInteger, wideLength, wideWord } from "../../platform/wide.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { floating } from "../../types/domains/domains.js";
import { Literal, powerOfTen, readLiteral } from "../../types/domains/literals.js";
import { encodeLiteral, signedInteger, widthOf } from "../../types/domains/numbers.js";

const zero: uint32 = 0x30;

// The decimal digits, the last one first.
function digitsOf(value: owned<Wide>): Uint32Vector {
    let digits = new Uint32Vector(0xffff_ffff);
    let rest = move(value);
    const ten = wideWord(10);
    while (wideLength(rest) !== 0) {
        digits.append(lowWord(remainderWide(rest, ten)));
        rest = quotientWide(rest, ten);
    }
    if (digits.count() === 0) digits.append(0);
    return move(digits);
}

function whole(bits: NumericBits, domain: NumericDomain): string {
    let output = createText();
    let value = wideInteger(bits);
    if (signedInteger(domain)) {
        value = signedWide(value, widthOf(domain));
        if (compareWide(value, wideWord(0)) < 0) {
            appendText(output, "-");
            value = negateWide(value);
        }
    }
    const digits = digitsOf(move(value));
    for (let left = digits.count(); left > 0; left -= 1) appendScalar(output, zero + digits.at(left - 1));
    return finishText(output);
}

// The value and half the distances to its neighbours, all over one denominator.
class Interval {
    value: Wide;
    unit: Wide;
    below: Wide;
    above: Wide;
    // The bounds themselves are read as this value if its significand is even.
    readonly closed: boolean;

    // The value is `significand * 2 ** (exponent - offset)`. It is `narrow` if the next smaller value is only half as far
    // away as the next larger one.
    constructor(significand: Wide, exponent: uint32, offset: uint32, narrow: boolean) {
        const twice: uint32 = narrow ? 2 : 1;
        const up: uint32 = exponent > offset ? exponent - offset : 0;
        const down: uint32 = offset > exponent ? offset - exponent : 0;
        this.value = shiftLeftWide(significand, up + twice);
        this.unit = shiftLeftWide(wideWord(1), down + twice);
        this.below = shiftLeftWide(wideWord(1), up);
        this.above = shiftLeftWide(wideWord(1), up + twice - 1);
        this.closed = (lowWord(significand) & 1) === 0;
    }

    scale(this: mut<Interval>, factor: Wide): void {
        this.value = multiplyWide(this.value, factor);
        this.below = multiplyWide(this.below, factor);
        this.above = multiplyWide(this.above, factor);
    }

    // Whether the rest is so small that the digits up to now already mean this value.
    low(): boolean {
        const order = compareWide(this.value, this.below);
        return this.closed ? order <= 0 : order < 0;
    }

    // Whether the next larger digit means this value too.
    high(): boolean {
        const order = compareWide(addWide(this.value, this.above), this.unit);
        return this.closed ? order >= 0 : order > 0;
    }

    // Whether ten times the value and its upper bound are still less than one unit.
    small(): boolean {
        const order = compareWide(multiplyWide(addWide(this.value, this.above), wideWord(10)), this.unit);
        return this.closed ? order < 0 : order <= 0;
    }

    grow(this: mut<Interval>, factor: Wide): void { this.unit = multiplyWide(this.unit, factor); }

    next(this: mut<Interval>): uint32 {
        this.scale(wideWord(10));
        const digit = lowWord(quotientWide(this.value, this.unit));
        this.value = remainderWide(this.value, this.unit);
        return digit;
    }
}

// Digits and the place of the point: `0.d1d2d3 * 10 ** (point - shift)`.
class Shortest {
    readonly digits: Uint32Vector;
    readonly point: uint32;

    constructor(digits: owned<Uint32Vector>, point: uint32) {
        this.digits = move(digits);
        this.point = point;
    }
}

// No exponent of a number is smaller than this.
const shift: uint32 = 400;

function shortest(interval: mut<Interval>): Shortest {
    const ten = wideWord(10);
    let point = shift;
    const bits = wideLength(interval.value);
    const wide = wideLength(interval.unit);
    // 1233 / 4096 is a little less than the logarithm of 2. The loops correct what is left.
    if (bits > wide) {
        const jump = ((bits - wide) * 1233) >> 12;
        const factor = powerOfTen(jump);
        interval.grow(factor);
        point += jump;
    } else {
        const jump = ((wide - bits) * 1233) >> 12;
        const factor = powerOfTen(jump);
        interval.scale(factor);
        point -= jump;
    }
    while (interval.high()) {
        interval.grow(ten);
        point += 1;
    }
    while (interval.small()) {
        interval.scale(ten);
        point -= 1;
    }
    let digits = new Uint32Vector(0xffff_ffff);
    while (true) {
        const digit = interval.next();
        const low = interval.low();
        const high = interval.high();
        if (!low && !high) {
            digits.append(digit);
            continue;
        }
        // The nearer one of the two, and in the middle between them the even one.
        const order = compareWide(shiftLeftWide(interval.value, 1), interval.unit);
        const up = high && (!low || order > 0 || (order === 0 && (digit & 1) !== 0));
        digits.append(up ? digit + 1 : digit);
        return new Shortest(move(digits), point);
    }
}

function zeros(output: mut<TextPieces>, count: uint32): void {
    for (let left = count; left > 0; left -= 1) appendText(output, "0");
}

function some(output: mut<TextPieces>, digits: Uint32Vector, from: uint32, to: uint32): void {
    for (let position = from; position < to; position += 1) appendScalar(output, zero + digits.at(position));
}

// The notation of JavaScript.
function written(output: mut<TextPieces>, digits: Uint32Vector, point: uint32): void {
    const count = digits.count();
    if (point > shift && point <= shift + 21) {
        const before = point - shift;
        some(output, digits, 0, count < before ? count : before);
        if (count <= before) zeros(output, before - count);
        else {
            appendText(output, ".");
            some(output, digits, before, count);
        }
        return;
    }
    if (point <= shift && point > shift - 6) {
        appendText(output, "0.");
        zeros(output, shift - point);
        some(output, digits, 0, count);
        return;
    }
    some(output, digits, 0, 1);
    if (count > 1) {
        appendText(output, ".");
        some(output, digits, 1, count);
    }
    appendText(output, point > shift ? "e+" : "e-");
    const size = digitsOf(wideWord(point > shift ? point - shift - 1 : shift + 1 - point));
    for (let left = size.count(); left > 0; left -= 1) appendScalar(output, zero + size.at(left - 1));
}

function real(bits: NumericBits, single: boolean): string {
    const field = single ? bits.low : bits.high;
    const fraction: uint32 = single ? 23 : 20;
    const mask: uint32 = single ? 0x7f_ffff : 0xf_ffff;
    const largest: uint32 = single ? 0xff : 0x7ff;
    const exponent = (field >> fraction) & largest;
    const above = field & mask;
    const empty = above === 0 && (single || bits.low === 0);
    if (exponent === largest && !empty) return "NaN";
    let output = createText();
    if (field >> 31 !== 0) appendText(output, "-");
    if (exponent === largest) appendText(output, "Infinity");
    else if (exponent === 0 && empty) appendText(output, "0");
    else {
        const width: uint32 = single ? 23 : 52;
        let significand = single ? wideWord(above) : addWide(shiftLeftWide(wideWord(above), 32), wideWord(bits.low));
        if (exponent !== 0) significand = addWide(significand, shiftLeftWide(wideWord(1), width));
        const bias: uint32 = single ? 127 : 1023;
        const power: uint32 = exponent === 0 ? 1 : exponent;
        let interval = new Interval(significand, power, bias + width, empty && exponent > 1);
        const number = shortest(interval);
        written(output, number.digits, number.point);
    }
    return finishText(output);
}

// A number as text: whole numbers in full, others with the fewest digits that mean the same number.
export function numberText(bits: NumericBits, domain: NumericDomain): string {
    if (!floating(domain)) return whole(bits, domain);
    return real(bits, widthOf(domain) === 32);
}

function decimals(source: SourceText, begin: uint32): uint32 {
    let position = begin;
    while (true) {
        const scalar = source.scalarAt(position);
        if (scalar === null || scalar < zero || scalar > zero + 9) return position;
        position += 1;
    }
}

// The end of a number that begins with a digit, or null.
function numberEnd(source: SourceText, begin: uint32, real: boolean): uint32 | null {
    let position = decimals(source, begin);
    if (position === begin) return null;
    if (real && source.hasScalar(position, 0x2e)) {
        const next = decimals(source, position + 1);
        if (next === position + 1) return null;
        position = next;
    }
    if (real && (source.hasScalar(position, 0x65) || source.hasScalar(position, 0x45))) {
        position += 1;
        if (source.hasScalar(position, 0x2b) || source.hasScalar(position, 0x2d)) position += 1;
        const next = decimals(source, position);
        if (next === position) return null;
        position = next;
    }
    return position;
}

// The number that the whole text means, or null.
export function numberIn(source: SourceText, domain: NumericDomain): NumericBits | null {
    const negative = source.hasScalar(0, 0x2d);
    let begin: uint32 = negative || source.hasScalar(0, 0x2b) ? 1 : 0;
    const real = floating(domain);
    const end = numberEnd(source, begin, real);
    if (end === null || end !== source.length) return null;
    // A zero in front of other digits would name another base.
    while (!real && begin + 1 < end && source.hasScalar(begin, zero)) begin += 1;
    let value = new Literal(real);
    return readLiteral(value, source, begin, end) ? encodeLiteral(value, negative, domain) : null;
}
