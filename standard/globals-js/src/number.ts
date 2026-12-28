declare function nativeParseFloat(text: string): float64;

export function parseFloat(text: string): float64 | null {
    const value = nativeParseFloat(text);
    if (value !== value) return null;
    return value;
}

function digitValue(b: uint8): int32 {
    if (b >= 0x30 && b <= 0x39) return int32(b - 0x30);
    if (b >= 0x41 && b <= 0x5A) return int32(b - 0x41) + 10;
    if (b >= 0x61 && b <= 0x7A) return int32(b - 0x61) + 10;
    return -1;
}

// ECMAScript WhiteSpace and LineTerminator differ from the whitespace of string.trim().
function isSpace(c: uint32): boolean {
    return (c >= 9 && c <= 13) || c === 32 || c === 0xA0 || c === 0x1680 || (c >= 0x2000 && c <= 0x200A)
        || c === 0x2028 || c === 0x2029 || c === 0x202F || c === 0x205F || c === 0x3000 || c === 0xFEFF;
}

function parseInteger(text: string, radix: int32): int64 | null {
    if (radix !== 0 && (radix < 2 || radix > 36)) return null;
    let start = text.start;
    while (true) {
        const next = start.next();
        const code = start.code;
        if (next === null || code === null || !isSpace(code)) break;
        start = next;
    }
    const bytes = text.slice(start).toBytes();
    if (bytes.count === 0) return null;
    let i: uint32 = 0;
    let negative = false;
    const first = bytes[0];
    if (first === 0x2B) {
        i = 1;
    } else if (first === 0x2D) {
        negative = true;
        i = 1;
    }
    if (i >= bytes.count) return null;
    let effective = radix;
    if (effective === 0) effective = 10;
    if ((radix === 0 || radix === 16) && i + 1 < bytes.count) {
        const marker = bytes[i];
        const next = bytes[i + 1];
        if (marker === 0x30 && (next === 0x78 || next === 0x58)) {
            effective = 16;
            i += 2;
        }
    }
    const maxPositive: uint64 = 9_223_372_036_854_775_807;
    const maxNegative: uint64 = 9_223_372_036_854_775_808;
    const limit: uint64 = negative ? maxNegative : maxPositive;
    let magnitude: uint64 = 0;
    let digits: uint32 = 0;
    while (i < bytes.count) {
        const digit = digitValue(bytes[i]);
        if (digit < 0 || digit >= effective) break;
        if (magnitude > (limit - uint64(digit)) / uint64(effective)) {
            throw new Error("ERR_OUT_OF_RANGE: The integer does not fit in int64");
        }
        magnitude = magnitude * uint64(effective) + uint64(digit);
        digits += 1;
        i += 1;
    }
    if (digits === 0) return null;
    if (!negative) return int64(magnitude);
    if (magnitude === 0) return 0;
    return -int64(magnitude - 1) - 1;
}

export function parseInt(text: string): int64 | null {
    return parseInteger(text, 0);
}

export function parseInt(text: string, radix: int32): int64 | null {
    return parseInteger(text, radix);
}

export function isNaN(value: float64): boolean {
    return value !== value;
}

export function isFinite(value: float64): boolean {
    return value === value && value !== 1.0 / 0.0 && value !== -1.0 / 0.0;
}
