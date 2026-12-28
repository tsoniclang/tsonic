import { parseInt64, parseUint64 } from "./integer";

// Check the range before casting. NaN fails both positive range tests.
export function uint32From(value: float64): uint32 {
    if (value >= 0 && value <= 4294967295) {
        const result = uint32(value);
        if (float64(result) === value) return result;
    }
    throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned 32-bit integer");
}

export function int32From(value: float64): int32 {
    if (value >= -2147483648 && value <= 2147483647) {
        const result = int32(value);
        if (float64(result) === value) return result;
    }
    throw new Error("ERR_OUT_OF_RANGE: Expected a signed 32-bit integer");
}

export function int64From(text: string): int64 {
    const value = parseInt64(text);
    if (value === null) throw new Error("ERR_OUT_OF_RANGE: Expected a signed 64-bit integer");
    return value;
}

export function uint64From(text: string): uint64 {
    const value = parseUint64(text);
    if (value === null) throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned 64-bit integer");
    return value;
}

export function uint8From(value: float64): uint8 {
    const result = uint32From(value);
    if (result > 255) throw new Error("ERR_OUT_OF_RANGE: Expected an unsigned byte");
    return uint8(result);
}
