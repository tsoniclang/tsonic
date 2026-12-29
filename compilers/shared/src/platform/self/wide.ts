// LLD 7 §6. Low word first. The empty magnitude denotes zero.
import { NumericBits } from "./bits.js";
import { createFloatCodec, packFloat } from "./ieee.js";

export class Wide {
    words: uint32[];
    readonly negative: boolean;

    constructor(words: owned<uint32[]>, negative: boolean) {
        while (words.len() !== 0 && words[words.len() - 1] === 0) {
            words.pop();
        }
        this.negative = negative && words.len() !== 0;
        this.words = move(words);
    }
}

const mask: uint64 = 0xffff_ffff;
const radix: uint64 = 0x1_0000_0000;

function digits(count: uint32): uint32[] {
    let words: uint32[] = [];
    words.reserve(count);
    while (words.len() < count) {
        words.push(0);
    }
    return move(words);
}

function word(words: uint32[], at: uint32): uint32 {
    return at < words.len() ? words[at] : 0;
}

function magnitude(words: uint32[], negative: boolean): Wide {
    let result: uint32[] = [];
    result.reserve(words.len());
    for (const value of words) {
        result.push(value);
    }
    return new Wide(move(result), negative);
}

export function wideWord(value: uint32): Wide {
    return new Wide([value], false);
}

export function wideInteger(bits: NumericBits): Wide {
    return new Wide([bits.word3, bits.word2, bits.word1, bits.word0], false);
}

export function lowWord(value: Wide): uint32 {
    const low = word(value.words, 0);
    return value.negative ? uint32(radix - uint64(low)) : low;
}

function nextWord(value: Wide, index: uint32, carry: boolean): uint32 {
    const part = word(value.words, index);
    if (!value.negative) {
        return part;
    }
    return carry ? uint32(radix - uint64(part)) : ~part;
}

export function wideBits(value: Wide): NumericBits {
    const last = lowWord(value);
    const third = nextWord(value, 1, last === 0);
    const second = nextWord(value, 2, (last | third) === 0);
    const first = nextWord(value, 3, (last | third | second) === 0);
    return new NumericBits(first, second, third, last);
}

function leadingZeros(value: uint32): uint32 {
    let zeros: uint32 = 0;
    let test: uint32 = 0x8000_0000;
    while (test !== 0 && (value & test) === 0) {
        zeros += 1;
        test >>>= 1;
    }
    return zeros;
}

export function wideLength(value: Wide): uint32 {
    const count = value.words.len();
    if (count === 0) {
        return 0;
    }
    return (count - 1) * 32 + (32 - leadingZeros(value.words[count - 1]));
}

export function truncateWide(value: float64): Wide | null {
    let codec = createFloatCodec();
    const packed = packFloat(codec, value, false);
    const bits = (uint64(packed.word2) << 32) | uint64(packed.word3);
    const exponent = uint32((bits >>> 52) & 2047);
    if (exponent === 2047) {
        return null;
    }
    if (exponent < 1023) {
        return wideWord(0);
    }
    let significand = (bits & 0x000f_ffff_ffff_ffff) | 0x0010_0000_0000_0000;
    if (exponent < 1075) {
        significand >>>= 1075 - exponent;
    }
    const whole = new Wide([uint32(significand), uint32(significand >>> 32)], value < 0.0);
    if (exponent <= 1075) {
        return move(whole);
    }
    return shiftLeftWide(whole, exponent - 1075);
}

export function appendDigit(target: mut<Wide>, base: uint32, digit: uint32): void {
    let carry = uint64(digit);
    for (let i: uint32 = 0; i < target.words.len(); i += 1) {
        carry += uint64(target.words[i]) * uint64(base);
        target.words[i] = uint32(carry);
        carry >>>= 32;
    }
    if (carry !== 0) {
        target.words.push(uint32(carry));
    }
}

function compare(a: uint32[], b: uint32[]): int32 {
    if (a.len() !== b.len()) {
        return a.len() < b.len() ? -1 : 1;
    }
    let i = a.len();
    while (i !== 0) {
        i -= 1;
        if (a[i] !== b[i]) {
            return a[i] < b[i] ? -1 : 1;
        }
    }
    return 0;
}

export function compareWide(left: Wide, right: Wide): int32 {
    if (left.negative !== right.negative) {
        return left.negative ? -1 : 1;
    }
    const order = compare(left.words, right.words);
    return left.negative ? -order : order;
}

function sum(a: uint32[], b: uint32[]): uint32[] {
    const count = a.len() > b.len() ? a.len() : b.len();
    let result: uint32[] = [];
    result.reserve(count + 1);
    let carry: uint64 = 0;
    for (let i: uint32 = 0; i < count; i += 1) {
        carry += uint64(word(a, i)) + uint64(word(b, i));
        result.push(uint32(carry));
        carry >>>= 32;
    }
    if (carry !== 0) {
        result.push(uint32(carry));
    }
    return move(result);
}

// The first magnitude is at least as large as the second.
function difference(a: uint32[], b: uint32[]): uint32[] {
    let result: uint32[] = [];
    result.reserve(a.len());
    let debt: uint64 = 0;
    for (let i: uint32 = 0; i < a.len(); i += 1) {
        const value = radix + uint64(a[i]) - uint64(word(b, i)) - debt;
        result.push(uint32(value));
        debt = value < radix ? 1 : 0;
    }
    return move(result);
}

function combine(a: Wide, b: Wide, subtract: boolean): Wide {
    const sign = b.negative !== subtract;
    if (a.negative === sign) {
        return new Wide(sum(a.words, b.words), sign);
    }
    if (compare(a.words, b.words) >= 0) {
        return new Wide(difference(a.words, b.words), a.negative);
    }
    return new Wide(difference(b.words, a.words), sign);
}

export function addWide(left: Wide, right: Wide): Wide {
    return combine(left, right, false);
}
export function subtractWide(left: Wide, right: Wide): Wide {
    return combine(left, right, true);
}
export function negateWide(value: Wide): Wide {
    return magnitude(value.words, !value.negative);
}
export function invertWide(value: Wide): Wide {
    return subtractWide(negateWide(value), wideWord(1));
}

export function multiplyWide(left: Wide, right: Wide): Wide {
    if (left.words.len() === 0 || right.words.len() === 0) {
        return wideWord(0);
    }
    let result = digits(left.words.len() + right.words.len());
    for (let i: uint32 = 0; i < left.words.len(); i += 1) {
        let carry: uint64 = 0;
        for (let j: uint32 = 0; j < right.words.len(); j += 1) {
            carry += uint64(left.words[i]) * uint64(right.words[j]) + uint64(result[i + j]);
            result[i + j] = uint32(carry);
            carry >>>= 32;
        }
        result[i + right.words.len()] = uint32(carry);
    }
    return new Wide(move(result), left.negative !== right.negative);
}

// Keep the extra high word even when it is zero. Division needs it.
function leftShift(words: uint32[], count: uint32): uint32[] {
    const whole = count / 32;
    const part = count % 32;
    let result: uint32[] = [];
    result.reserve(words.len() + whole + 1);
    while (result.len() < whole) {
        result.push(0);
    }
    let carry: uint64 = 0;
    for (const digit of words) {
        carry |= uint64(digit) << part;
        result.push(uint32(carry));
        carry >>>= 32;
    }
    result.push(uint32(carry));
    return move(result);
}

function rightShift(words: uint32[], count: uint32): uint32[] {
    const whole = count / 32;
    const part = count % 32;
    if (whole >= words.len()) {
        return [];
    }
    let result: uint32[] = [];
    result.reserve(words.len() - whole);
    for (let i = whole; i < words.len(); i += 1) {
        const pair = (uint64(word(words, i + 1)) << 32) | uint64(words[i]);
        result.push(uint32(pair >>> part));
    }
    return move(result);
}

export function shiftLeftWide(value: Wide, count: uint32): Wide {
    if (value.words.len() === 0) {
        return wideWord(0);
    }
    return new Wide(leftShift(value.words, count), value.negative);
}

export function shiftRightWide(value: Wide, count: uint32): Wide {
    if (!value.negative) {
        return new Wide(rightShift(value.words, count), false);
    }
    const inverse = invertWide(value);
    const shifted = new Wide(rightShift(inverse.words, count), false);
    return invertWide(shifted);
}

function divideOne(words: uint32[], by: uint32, remainder: boolean, negative: boolean): Wide {
    let result = digits(remainder ? 1 : words.len());
    let rest: uint64 = 0;
    let i = words.len();
    while (i !== 0) {
        i -= 1;
        rest = (rest << 32) | uint64(words[i]);
        if (!remainder) {
            result[i] = uint32(rest / uint64(by));
        }
        rest %= uint64(by);
    }
    if (remainder) {
        result[0] = uint32(rest);
    }
    return new Wide(move(result), negative);
}

// Return the final borrow after subtracting a shifted multiple.
function takeProduct(rest: mut<uint32[]>, divisor: uint32[], at: uint32, estimate: uint64): boolean {
    let carry: uint64 = 0;
    let debt: uint64 = 0;
    for (let i: uint32 = 0; i <= divisor.len(); i += 1) {
        carry += estimate * uint64(word(divisor, i));
        const difference = radix + uint64(rest[at + i]) - (carry & mask) - debt;
        debt = difference < radix ? 1 : 0;
        rest[at + i] = uint32(difference);
        carry >>>= 32;
    }
    return debt !== 0;
}

function restore(rest: mut<uint32[]>, divisor: uint32[], at: uint32): void {
    let carry: uint64 = 0;
    for (let i: uint32 = 0; i < divisor.len(); i += 1) {
        carry += uint64(rest[at + i]) + uint64(divisor[i]);
        rest[at + i] = uint32(carry);
        carry >>>= 32;
    }
    const high = at + divisor.len();
    rest[high] = uint32(uint64(rest[high]) + carry);
}

function divideMany(a: uint32[], b: uint32[], remainder: boolean, negative: boolean): Wide {
    const shift = leadingZeros(b[b.len() - 1]);
    let divisor = leftShift(b, shift);
    divisor.pop();
    let rest = leftShift(a, shift);
    const count = divisor.len();
    const first = uint64(divisor[count - 1]);
    const second = uint64(divisor[count - 2]);
    let at = rest.len() - count;
    let result = digits(remainder ? 0 : at);
    while (at > 0) {
        at -= 1;
        const high = at + count;
        const top = (uint64(rest[high]) << 32) | uint64(rest[high - 1]);
        let guess = top / first;
        let low = top % first;
        while (guess > mask || guess * second > ((low << 32) | uint64(rest[high - 2]))) {
            guess -= 1;
            low += first;
            if (low > mask) {
                break;
            }
        }
        if (takeProduct(rest, divisor, at, guess)) {
            guess -= 1;
            restore(rest, divisor, at);
        }
        if (!remainder) {
            result[at] = uint32(guess);
        }
    }
    if (remainder) {
        return new Wide(rightShift(rest, shift), negative);
    }
    return new Wide(move(result), negative);
}

function divide(left: Wide, right: Wide, remainder: boolean): Wide {
    if (right.words.len() === 0) {
        throw new Error("Division by zero");
    }
    const negative = remainder ? left.negative : left.negative !== right.negative;
    if (compare(left.words, right.words) < 0) {
        if (remainder) {
            return magnitude(left.words, negative);
        }
        return wideWord(0);
    }
    if (right.words.len() === 1) {
        return divideOne(left.words, right.words[0], remainder, negative);
    }
    return divideMany(left.words, right.words, remainder, negative);
}

export function quotientWide(left: Wide, right: Wide): Wide {
    return divide(left, right, false);
}
export function remainderWide(left: Wide, right: Wide): Wide {
    return divide(left, right, true);
}

function complement(words: mut<uint32[]>): void {
    let carry: uint64 = 1;
    for (let i: uint32 = 0; i < words.len(); i += 1) {
        carry += uint64(~words[i]);
        words[i] = uint32(carry);
        carry >>>= 32;
    }
}

function extended(value: Wide, count: uint32): uint32[] {
    let words: uint32[] = [];
    words.reserve(count);
    for (let i: uint32 = 0; i < count; i += 1) {
        words.push(word(value.words, i));
    }
    if (value.negative) {
        complement(words);
    }
    return move(words);
}

function bitwise(left: Wide, right: Wide, op: uint32): Wide {
    const count = 1 + (left.words.len() >= right.words.len() ? left.words.len() : right.words.len());
    let words = extended(left, count);
    const other = extended(right, count);
    for (let i: uint32 = 0; i < count; i += 1) {
        if (op === 0) {
            words[i] &= other[i];
        } else if (op === 1) {
            words[i] |= other[i];
        } else {
            words[i] ^= other[i];
        }
    }
    const negative = words[count - 1] !== 0;
    if (negative) {
        complement(words);
    }
    return new Wide(move(words), negative);
}

export function andWide(left: Wide, right: Wide): Wide {
    return bitwise(left, right, 0);
}
export function orWide(left: Wide, right: Wide): Wide {
    return bitwise(left, right, 1);
}
export function xorWide(left: Wide, right: Wide): Wide {
    return bitwise(left, right, 2);
}

export function unsignedWide(value: Wide, width: uint32): Wide {
    const part = width % 32;
    const count = width / 32 + (part === 0 ? uint32(0) : uint32(1));
    if (!value.negative && count > value.words.len()) {
        return magnitude(value.words, false);
    }
    let words = extended(value, count);
    if (part !== 0) {
        words[count - 1] &= (uint32(1) << part) - 1;
    }
    return new Wide(move(words), false);
}

export function signedWide(value: Wide, width: uint32): Wide {
    const low = unsignedWide(value, width);
    if (width === 0 || wideLength(low) < width) {
        return move(low);
    }
    return subtractWide(low, shiftLeftWide(wideWord(1), width));
}
