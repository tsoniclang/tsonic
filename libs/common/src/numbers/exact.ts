import { bfloat16 } from "lang:numbers";
import { parseInt64, parseUint64 } from "./integer";

// Check the range before casting. NaN fails both positive range tests.
export function uint32From(value: float64): uint32 {
    if (value >= 0 && value <= 4294967295) {
        const result = uint32(value);
        if (float64(result) === value) {
            return result;
        }
    }
    throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned 32-bit integer");
}

export function int32From(value: float64): int32 {
    if (value >= -2147483648 && value <= 2147483647) {
        const result = int32(value);
        if (float64(result) === value) {
            return result;
        }
    }
    throw new Error("ERR_OUT_OF_RANGE: Expected a signed 32-bit integer");
}

export function int64From(text: string): int64 {
    const value = parseInt64(text);
    if (value === null) {
        throw new Error("ERR_OUT_OF_RANGE: Expected a signed 64-bit integer");
    }
    return value;
}

export function uint64From(text: string): uint64 {
    const value = parseUint64(text);
    if (value === null) {
        throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned 64-bit integer");
    }
    return value;
}

export function uint8From(value: float64): uint8 {
    const result = uint32From(value);
    if (result > 255) {
        throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned byte");
    }
    return uint8(result);
}

// Each input has already widened exactly within its original domain.
type Wide = int128 | uint128 | float64;
const sign = uint128(1) << 127;
const limit = float64(sign);

function negativeZero(x: float64): boolean {
    return x === 0.0 && 1.0 / x < 0.0;
}

function signed(x: Wide): int128 | null {
    if (is<int128>(x)) {
        return x;
    }
    if (is<uint128>(x)) {
        return x < sign ? int128(x) : null;
    }
    // The upper bound is exclusive. A rounded maximum would include 2^127.
    if (!(x >= -limit && x < limit) || negativeZero(x)) {
        return null;
    }
    const n = int128(x);
    return float64(n) === x ? n : null;
}

function unsigned(x: Wide): uint128 | null {
    if (is<uint128>(x)) {
        return x;
    }
    if (is<int128>(x)) {
        return x >= 0 ? uint128(x) : null;
    }
    if (!(x >= 0.0 && x < 2.0 * limit) || negativeZero(x)) {
        return null;
    }
    const n = uint128(x);
    return float64(n) === x ? n : null;
}

// Every exactly representable result in a smaller float also fits binary64.
function floating(x: Wide): float64 | null {
    if (is<float64>(x)) {
        return x;
    }
    if (is<int128>(x)) {
        const n = float64(x);
        return n < limit && int128(n) === x ? n : null;
    }
    const n = float64(x);
    return n < 2.0 * limit && uint128(n) === x ? n : null;
}

// The second argument selects a closed result type at an open numeric call.
export function project(x: Wide, target: int8): int8 | null {
    const n = signed(x);
    if (n === null || n < -128 || n > 127) {
        return null;
    }
    return int8(n);
}

export function project(x: Wide, target: uint8): uint8 | null {
    const n = unsigned(x);
    if (n === null || n > 255) {
        return null;
    }
    return uint8(n);
}

export function project(x: Wide, target: int16): int16 | null {
    const n = signed(x);
    if (n === null || n < -32768 || n > 32767) {
        return null;
    }
    return int16(n);
}

export function project(x: Wide, target: uint16): uint16 | null {
    const n = unsigned(x);
    if (n === null || n > 65535) {
        return null;
    }
    return uint16(n);
}

export function project(x: Wide, target: int32): int32 | null {
    const n = signed(x);
    if (n === null || n < -2147483648 || n > 2147483647) {
        return null;
    }
    return int32(n);
}

export function project(x: Wide, target: uint32): uint32 | null {
    const n = unsigned(x);
    if (n === null || n > 4294967295) {
        return null;
    }
    return uint32(n);
}

export function project(x: Wide, target: int64): int64 | null {
    const n = signed(x);
    if (n === null || n < -9223372036854775808 || n > 9223372036854775807) {
        return null;
    }
    return int64(n);
}

export function project(x: Wide, target: uint64): uint64 | null {
    const n = unsigned(x);
    if (n === null || n > 18446744073709551615) {
        return null;
    }
    return uint64(n);
}

export function project(x: Wide, target: int128): int128 | null {
    return signed(x);
}

export function project(x: Wide, target: uint128): uint128 | null {
    return unsigned(x);
}

export function project(x: Wide, target: float16): float16 | null {
    const n = floating(x);
    if (n === null) {
        return null;
    }
    const result = float16(n);
    return n !== n || float64(result) === n ? result : null;
}

export function project(x: Wide, target: bfloat16): bfloat16 | null {
    const n = floating(x);
    if (n === null) {
        return null;
    }
    const result = bfloat16(n);
    return n !== n || float64(result) === n ? result : null;
}

export function project(x: Wide, target: float32): float32 | null {
    const n = floating(x);
    if (n === null) {
        return null;
    }
    const result = float32(n);
    return n !== n || float64(result) === n ? result : null;
}

export function project(x: Wide, target: float64): float64 | null {
    return floating(x);
}
