import { wrappingNegate } from "lang:arithmetic";
import { start } from "../text/positions";

// Positive and negative cutoffs are magnitudes. Zero is valid with either sign.
function digits(text: string, positive: uint128, negative: uint128): uint128 | null {
    const sign = text.start().code() ?? 0;
    const limit = sign === 45 ? negative : positive;
    const quotient = limit / 10;
    const remainder = limit % 10;
    let first = true;
    let seen = false;
    let value: uint128 = 0;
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
        const digit = uint128(code.code - 48);
        if (value > quotient || (value === quotient && digit > remainder)) {
            return null;
        }
        value = value * 10 + digit;
        seen = true;
    }
    return seen ? value : null;
}

function signed(text: string, maximum: uint128): int128 | null {
    const value = digits(text, maximum, maximum + 1);
    if (value === null) {
        return null;
    }
    return (text.start().code() ?? 0) === 45 ? int128(wrappingNegate(value)) : int128(value);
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
    const n = signed(text, 2147483647);
    return n === null ? null : int32(n);
}

export function parseInt64(text: string): int64 | null {
    const n = signed(text, 9223372036854775807);
    return n === null ? null : int64(n);
}

export function parseInt128(text: string): int128 | null {
    const n = signed(text, 170141183460469231731687303715884105727);
    return n === null ? null : int128(n);
}

export function parseUint8(text: string): uint8 | null {
    const n = digits(text, 255, 0);
    return n === null ? null : uint8(n);
}

export function parseUint16(text: string): uint16 | null {
    const n = digits(text, 65535, 0);
    return n === null ? null : uint16(n);
}

export function parseUint32(text: string): uint32 | null {
    const n = digits(text, 4294967295, 0);
    return n === null ? null : uint32(n);
}

export function parseUint64(text: string): uint64 | null {
    const n = digits(text, 18446744073709551615, 0);
    return n === null ? null : uint64(n);
}

export function parseUint128(text: string): uint128 | null {
    const n = digits(text, 340282366920938463463374607431768211455, 0);
    return n === null ? null : uint128(n);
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
