import { Buffer } from "node:buffer";
import { expandBFloat, packBFloat, roundBFloat } from "./round.mjs";
import { separator as noSeparator } from "./fault.mjs";

// The order of the characters. It differs from the order of the units only between U+E000 to U+FFFF and what is above.
export function compareText(a, b) {
    if (a === b) return 0;
    const count = Math.min(a.length, b.length);
    for (let index = 0; index < count; index += 1) {
        const first = a.charCodeAt(index), second = b.charCodeAt(index);
        if (first === second) continue;
        // Halves of a pair come behind everything else.
        const one = first >= 0xe000 ? first - 0x800 : first >= 0xd800 ? first + 0x2000 : first;
        const two = second >= 0xe000 ? second - 0x800 : second >= 0xd800 ? second + 0x2000 : second;
        return one < two ? -1 : 1;
    }
    return a.length < b.length ? -1 : 1;
}

export function countCharacters(text) {
    let count = text.length;
    for (let index = 0; index < text.length; index += 1) if ((text.charCodeAt(index) & 0xfc00) === 0xdc00) count -= 1;
    return count;
}

export function countBytes(text) {
    if (text.length >= 16) return Buffer.byteLength(text);
    let count = text.length;
    for (let index = 0; index < text.length; index += 1) {
        const unit = text.charCodeAt(index);
        // Each half of a pair counts two of its four bytes.
        if (unit >= 0x80) count += unit >= 0x800 && (unit & 0xf800) !== 0xd800 ? 2 : 1;
    }
    return count;
}

// The property White_Space of Unicode. The `trim` of JavaScript takes U+FEFF away too, and leaves U+0085.
function isSpace(unit) {
    return unit === 0x20 || (unit >= 0x09 && unit <= 0x0d) || (unit >= 0x85 && (unit === 0x85 || unit === 0xa0 || unit === 0x1680
        || (unit >= 0x2000 && unit <= 0x200a) || unit === 0x2028 || unit === 0x2029 || unit === 0x202f || unit === 0x205f || unit === 0x3000));
}

export function trimText(text) {
    let start = 0, end = text.length;
    while (start < end && isSpace(text.charCodeAt(start))) start += 1;
    while (end > start && isSpace(text.charCodeAt(end - 1))) end -= 1;
    return text.slice(start, end);
}

export function splitText(text, separator, operation, site, start, end) {
    if (separator === "") noSeparator(operation, site, start, end);
    return text.split(separator);
}

// In a text for `replaceAll` a dollar sign has a meaning, and in the result of a function it has none.
export function replaceText(text, separator, other, operation, site, start, end) {
    if (separator === "") noSeparator(operation, site, start, end);
    return text.replaceAll(separator, () => other);
}

const encoder = new TextEncoder(), decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

// A list of uint8 with the text in UTF-8.
export function encodeText(text) {
    const data = encoder.encode(text);
    return { data, count: data.length };
}

// The text of a part of bytes, or null if they are not valid UTF-8.
export function decodeText({ data, start, count }) {
    try {
        return decoder.decode(data.subarray(start, start + count));
    } catch (error) {
        if (error instanceof TypeError) return null;
        throw error;
    }
}

export function textOfCode(code) { return code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) ? null : String.fromCodePoint(code); }

export function showDouble(value) { return value === 0 && 1 / value < 0 ? "-0" : String(value); }

const half = new Float16Array(1), halfWord = new Uint16Array(half.buffer);
const single = new Float32Array(1), pattern = new Int32Array(single.buffer);

const tens = Array.from({ length: 23 }, (_, power) => Number("1e" + power));

// The shortest digits that give the same float32 again, in the notation of JavaScript.
export function showSingle(value) {
    if (value === 0 || !Number.isFinite(value)) return showDouble(value);
    const size = Math.abs(value);
    single[0] = size;
    // Below a power of two the next number is nearer than above it.
    const uneven = (pattern[0] & 0x7fffff) === 0;
    if (!uneven && size > 1e-10 && size < 1e21) {
        const low = (size + step(size, -1)) / 2, high = (size + step(size, 1)) / 2;
        // Up to 10^22 a power of ten is exact, so each result of `*` and `/` has one rounding. What is too near to a limit is left to the exact way.
        for (let places = -Math.floor(Math.log10(size)) - 1; ; places += 1) {
            const scaled = places < 0 ? size / tens[-places] : size * tens[places], digits = Math.round(scaled);
            const near = places < 0 ? digits * tens[-places] : digits / tens[places];
            // Two texts are equally near, and they fit or are close to it.
            if (Math.abs(scaled - digits) > 0.499999 && Math.abs(near - size) < (high - low) * 0.50001) break;
            if (near === low || near === high) break;
            if (near > low && near < high) return String(value < 0 ? -near : near);
        }
    }
    return showExactly(value, uneven, readSingle);
}

export function showHalf(value) {
    if (value === 0 || !Number.isFinite(value)) return showDouble(value);
    half[0] = value;
    return showExactly(value, (halfWord[0] & 1023) === 0, readHalf);
}

export function showBFloat(value) {
    if (value === 0 || !Number.isFinite(value)) return showDouble(value);
    return showExactly(value, (packBFloat(value) & 127) === 0, readBFloat);
}

// The nearest text with these digits behind the point, and in the middle between two the one whose last digit is even.
function nearest(value, digits) {
    const near = value.toExponential(digits);
    // In the middle between two texts with up to nine digits, a float32 that both of them mean has a fraction of at most 14 binary digits.
    // So 60 digits show all of it.
    if (Number.isInteger(value) || !Number.isInteger(value * 16384)) return near;
    // `toExponential` takes the larger one of the two.
    const all = value.toExponential(60), power = all.indexOf("e"), end = all.indexOf(".") + digits + (digits === 0 ? 0 : 1);
    const rest = all.slice(digits === 0 ? end + 1 : end, power);
    return /^50*$/.test(rest) && "02468".includes(all[end - 1]) ? all.slice(0, end) + all.slice(power) : near;
}

function showExactly(value, uneven, read) {
    for (let digits = 0; ; digits += 1) {
        const near = nearest(value, digits);
        if (read(near) === value) return String(Number(near));
        if (!uneven) continue;
        // The nearest digits can be on the narrow side. Then the next ones above can fit.
        const [, sign, head, tail, exponent] = /^(-?)(\d)\.?(\d*)e([+-]\d+)$/.exec(near);
        const above = sign + (Number(head + tail) + 1) + "e" + (Number(exponent) - digits);
        if (read(above) === value) return String(Number(above));
    }
}

// `low` and `high` are the limits of a type with up to 32 bits.
export function readInteger(text, low, high) {
    if (!/^[+-]?[0-9]+$/.test(text)) return null;
    const value = Number(text);
    return value < low || value > high ? null : value + 0;
}

// The same for 64 and 128 bits, with limits and result as bigint.
export function readWide(text, low, high) {
    const found = /^([+-]?)0*([0-9]+)$/.exec(text);
    if (found === null || found[2].length > 39) return null;
    const value = found[1] === "-" ? -BigInt(found[2]) : BigInt(found[2]);
    return value < low || value > high ? null : value;
}

const decimal = /^([+-]?)([0-9]+)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/;

export function readDouble(text) {
    if (!decimal.test(text)) return null;
    const value = Number(text);
    return Number.isFinite(value) ? value : null;
}

export function readSingle(text) { return rounded(text, Math.fround, step, 3.4028234663852886e38, 2 ** 128); }
export function readHalf(text) { return rounded(text, Math.f16round, stepHalf, 65504, 65536); }
export function readBFloat(text) { return rounded(text, roundBFloat, stepBFloat, expandBFloat(0x7f7f), 2 ** 128); }

function stepHalf(value, by) {
    half[0] = value;
    halfWord[0] += by;
    return half[0];
}

function stepBFloat(value, by) { return expandBFloat(packBFloat(value) + by); }

// Rounding to binary64 can give the exact midpoint between consecutive values. Then the original digits decide.
function rounded(text, round, next, largest, overflow) {
    const found = decimal.exec(text);
    if (found === null) return null;
    const value = Number(text), near = round(value);
    if (near === value) return Number.isFinite(near) ? near : null;
    const size = Math.abs(value), below = size < Math.abs(near) ? next(Math.abs(near), -1) : Math.abs(near);
    const above = below === largest ? overflow : next(below, 1);
    if (size !== (below + above) / 2) return Number.isFinite(near) ? near : null;
    const side = compareDigits(found, size), result = side === 0 ? Math.abs(near) : side < 0 ? below : above;
    return result > largest ? null : value < 0 ? -result : result;
}

function step(value, by) {
    single[0] = value;
    pattern[0] += by;
    return single[0];
}

// Compares the size of a decimal text with a number exactly.
function compareDigits([, , whole, fraction = "", exponent = "0"], value) {
    let digits = BigInt(whole + fraction), scale = Number(exponent) - fraction.length, shift = 0;
    while (!Number.isInteger(value)) { value *= 2; shift += 1; }
    let other = BigInt(value);
    digits <<= BigInt(shift);
    if (scale < 0) other *= 10n ** BigInt(-scale); else digits *= 10n ** BigInt(scale);
    return digits < other ? -1 : digits > other ? 1 : 0;
}
