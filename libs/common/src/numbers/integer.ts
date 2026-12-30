import { wrappingNegate } from "lang:arithmetic";
import { start } from "../text/positions";

type Magnitude = uint32 | uint64 | uint128;

function digit<I extends Magnitude>(code: uint32): I {
    switch (code) {
        case 49:
            return 1;
        case 50:
            return 2;
        case 51:
            return 3;
        case 52:
            return 4;
        case 53:
            return 5;
        case 54:
            return 6;
        case 55:
            return 7;
        case 56:
            return 8;
        case 57:
            return 9;
        default:
            return 0;
    }
}

// Positive and negative cutoffs are magnitudes. Zero is valid with either sign.
// The magnitude has the smallest of three widths, so a short number needs no wide arithmetic.
function digits<I extends Magnitude>(text: string, positive: I, negative: I): I | null {
    const sign = text.start().code() ?? 0;
    const limit = sign === 45 ? negative : positive;
    const quotient = limit / 10;
    const remainder = limit % 10;
    let first = true;
    let seen = false;
    let value: I = 0;
    for (const code of text) {
        if (first) {
            first = false;
            if (code.code === 43 || code.code === 45) {
                continue;
            }
        }
        if (code.code < 48 || code.code > 57) {
            return null;
        }
        const next = digit<I>(code.code);
        if (value > quotient || (value === quotient && next > remainder)) {
            return null;
        }
        value = value * 10 + next;
        seen = true;
    }
    return seen ? value : null;
}

// The magnitude of a negative minimum is one more than the maximum.
function signed(text: string, maximum: uint32): int32 | null {
    const value = digits<uint32>(text, maximum, maximum + 1);
    if (value === null) {
        return null;
    }
    return (text.start().code() ?? 0) === 45 ? int32(wrappingNegate(value)) : int32(value);
}

export function parseInt8(text: string): int8 | null {
    const n = signed(text, 127);
    return n === null ? null : int8(n);
}

export function parseInt16(text: string): int16 | null {
    const n = signed(text, 32767);
    return n === null ? null : int16(n);
}

export function parseInt32(text: string): int32 | null {
    return signed(text, 2147483647);
}

export function parseInt64(text: string): int64 | null {
    const value = digits<uint64>(text, 9223372036854775807, 9223372036854775808);
    if (value === null) {
        return null;
    }
    return (text.start().code() ?? 0) === 45 ? int64(wrappingNegate(value)) : int64(value);
}

export function parseInt128(text: string): int128 | null {
    const maximum: uint128 = 170141183460469231731687303715884105727;
    const value = digits<uint128>(text, maximum, maximum + 1);
    if (value === null) {
        return null;
    }
    return (text.start().code() ?? 0) === 45 ? int128(wrappingNegate(value)) : int128(value);
}

export function parseUint8(text: string): uint8 | null {
    const n = digits<uint32>(text, 255, 0);
    return n === null ? null : uint8(n);
}

export function parseUint16(text: string): uint16 | null {
    const n = digits<uint32>(text, 65535, 0);
    return n === null ? null : uint16(n);
}

export function parseUint32(text: string): uint32 | null {
    return digits<uint32>(text, 4294967295, 0);
}

export function parseUint64(text: string): uint64 | null {
    return digits<uint64>(text, 18446744073709551615, 0);
}

export function parseUint128(text: string): uint128 | null {
    return digits<uint128>(text, 340282366920938463463374607431768211455, 0);
}

function digitText(value: uint128): string {
    if (value < 5) {
        if (value < 2) {
            return value === 0 ? "0" : "1";
        }
        if (value === 2) {
            return "2";
        }
        return value === 3 ? "3" : "4";
    }
    if (value < 7) {
        return value === 5 ? "5" : "6";
    }
    if (value === 7) {
        return "7";
    }
    return value === 8 ? "8" : "9";
}

export function unsignedText(value: uint128): string {
    let remaining = value;
    let result = digitText(remaining % 10);
    while (remaining >= 10) {
        remaining /= 10;
        result = digitText(remaining % 10) + result;
    }
    return result;
}

export function signedText(value: int128): string {
    if (value >= 0) {
        return unsignedText(uint128(value));
    }
    return "-" + unsignedText(wrappingNegate(uint128(value)));
}
