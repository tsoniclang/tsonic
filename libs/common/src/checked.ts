import { sum, difference, product, quotient, rest, raised, shifted, requireFit } from "./numbers/checked";

export function add(a: int8, b: int8): int8 {
    return sum<int8>(a, b, -128, 127);
}
export function subtract(a: int8, b: int8): int8 {
    return difference<int8>(a, b, -128, 127);
}
export function multiply(a: int8, b: int8): int8 {
    return product<int8>(a, b, -128, 127);
}
export function divide(a: int8, b: int8): int8 {
    return quotient<int8>(a, b, -128);
}
export function remainder(a: int8, b: int8): int8 {
    return rest<int8>(a, b, -128);
}
export function negate(a: int8): int8 {
    return difference<int8>(0, a, -128, 127);
}
export function power(a: int8, n: uint32): int8 {
    return raised<int8>(a, n, -128, 127);
}
export function shiftLeft(a: int8, n: uint32): int8 {
    return shifted<int8>(a, n, 8, -128, 127);
}

export function add(a: uint8, b: uint8): uint8 {
    return sum<uint8>(a, b, 0, 255);
}
export function subtract(a: uint8, b: uint8): uint8 {
    return difference<uint8>(a, b, 0, 255);
}
export function multiply(a: uint8, b: uint8): uint8 {
    return product<uint8>(a, b, 0, 255);
}
export function divide(a: uint8, b: uint8): uint8 {
    return quotient<uint8>(a, b, 0);
}
export function remainder(a: uint8, b: uint8): uint8 {
    return rest<uint8>(a, b, 0);
}
export function negate(a: uint8): uint8 {
    return difference<uint8>(0, a, 0, 255);
}
export function power(a: uint8, n: uint32): uint8 {
    return raised<uint8>(a, n, 0, 255);
}
export function shiftLeft(a: uint8, n: uint32): uint8 {
    return shifted<uint8>(a, n, 8, 0, 255);
}

export function add(a: int16, b: int16): int16 {
    return sum<int16>(a, b, -32768, 32767);
}
export function subtract(a: int16, b: int16): int16 {
    return difference<int16>(a, b, -32768, 32767);
}
export function multiply(a: int16, b: int16): int16 {
    return product<int16>(a, b, -32768, 32767);
}
export function divide(a: int16, b: int16): int16 {
    return quotient<int16>(a, b, -32768);
}
export function remainder(a: int16, b: int16): int16 {
    return rest<int16>(a, b, -32768);
}
export function negate(a: int16): int16 {
    return difference<int16>(0, a, -32768, 32767);
}
export function power(a: int16, n: uint32): int16 {
    return raised<int16>(a, n, -32768, 32767);
}
export function shiftLeft(a: int16, n: uint32): int16 {
    return shifted<int16>(a, n, 16, -32768, 32767);
}

export function add(a: uint16, b: uint16): uint16 {
    return sum<uint16>(a, b, 0, 65535);
}
export function subtract(a: uint16, b: uint16): uint16 {
    return difference<uint16>(a, b, 0, 65535);
}
export function multiply(a: uint16, b: uint16): uint16 {
    return product<uint16>(a, b, 0, 65535);
}
export function divide(a: uint16, b: uint16): uint16 {
    return quotient<uint16>(a, b, 0);
}
export function remainder(a: uint16, b: uint16): uint16 {
    return rest<uint16>(a, b, 0);
}
export function negate(a: uint16): uint16 {
    return difference<uint16>(0, a, 0, 65535);
}
export function power(a: uint16, n: uint32): uint16 {
    return raised<uint16>(a, n, 0, 65535);
}
export function shiftLeft(a: uint16, n: uint32): uint16 {
    return shifted<uint16>(a, n, 16, 0, 65535);
}

export function add(a: int32, b: int32): int32 {
    return sum<int32>(a, b, -2147483648, 2147483647);
}
export function subtract(a: int32, b: int32): int32 {
    return difference<int32>(a, b, -2147483648, 2147483647);
}
export function multiply(a: int32, b: int32): int32 {
    return product<int32>(a, b, -2147483648, 2147483647);
}
export function divide(a: int32, b: int32): int32 {
    return quotient<int32>(a, b, -2147483648);
}
export function remainder(a: int32, b: int32): int32 {
    return rest<int32>(a, b, -2147483648);
}
export function negate(a: int32): int32 {
    return difference<int32>(0, a, -2147483648, 2147483647);
}
export function power(a: int32, n: uint32): int32 {
    return raised<int32>(a, n, -2147483648, 2147483647);
}
export function shiftLeft(a: int32, n: uint32): int32 {
    return shifted<int32>(a, n, 32, -2147483648, 2147483647);
}

export function add(a: uint32, b: uint32): uint32 {
    return sum<uint32>(a, b, 0, 4294967295);
}
export function subtract(a: uint32, b: uint32): uint32 {
    return difference<uint32>(a, b, 0, 4294967295);
}
export function multiply(a: uint32, b: uint32): uint32 {
    return product<uint32>(a, b, 0, 4294967295);
}
export function divide(a: uint32, b: uint32): uint32 {
    return quotient<uint32>(a, b, 0);
}
export function remainder(a: uint32, b: uint32): uint32 {
    return rest<uint32>(a, b, 0);
}
export function negate(a: uint32): uint32 {
    return difference<uint32>(0, a, 0, 4294967295);
}
export function power(a: uint32, n: uint32): uint32 {
    return raised<uint32>(a, n, 0, 4294967295);
}
export function shiftLeft(a: uint32, n: uint32): uint32 {
    return shifted<uint32>(a, n, 32, 0, 4294967295);
}

export function add(a: int64, b: int64): int64 {
    return sum<int64>(a, b, -9223372036854775808, 9223372036854775807);
}
export function subtract(a: int64, b: int64): int64 {
    return difference<int64>(a, b, -9223372036854775808, 9223372036854775807);
}
export function multiply(a: int64, b: int64): int64 {
    return product<int64>(a, b, -9223372036854775808, 9223372036854775807);
}
export function divide(a: int64, b: int64): int64 {
    return quotient<int64>(a, b, -9223372036854775808);
}
export function remainder(a: int64, b: int64): int64 {
    return rest<int64>(a, b, -9223372036854775808);
}
export function negate(a: int64): int64 {
    return difference<int64>(0, a, -9223372036854775808, 9223372036854775807);
}
export function power(a: int64, n: uint32): int64 {
    return raised<int64>(a, n, -9223372036854775808, 9223372036854775807);
}
export function shiftLeft(a: int64, n: uint32): int64 {
    return shifted<int64>(a, n, 64, -9223372036854775808, 9223372036854775807);
}

export function add(a: uint64, b: uint64): uint64 {
    return sum<uint64>(a, b, 0, 18446744073709551615);
}
export function subtract(a: uint64, b: uint64): uint64 {
    return difference<uint64>(a, b, 0, 18446744073709551615);
}
export function multiply(a: uint64, b: uint64): uint64 {
    return product<uint64>(a, b, 0, 18446744073709551615);
}
export function divide(a: uint64, b: uint64): uint64 {
    return quotient<uint64>(a, b, 0);
}
export function remainder(a: uint64, b: uint64): uint64 {
    return rest<uint64>(a, b, 0);
}
export function negate(a: uint64): uint64 {
    return difference<uint64>(0, a, 0, 18446744073709551615);
}
export function power(a: uint64, n: uint32): uint64 {
    return raised<uint64>(a, n, 0, 18446744073709551615);
}
export function shiftLeft(a: uint64, n: uint32): uint64 {
    return shifted<uint64>(a, n, 64, 0, 18446744073709551615);
}

export function add(a: int128, b: int128): int128 {
    return sum<int128>(a, b, -170141183460469231731687303715884105728, 170141183460469231731687303715884105727);
}
export function subtract(a: int128, b: int128): int128 {
    return difference<int128>(a, b, -170141183460469231731687303715884105728, 170141183460469231731687303715884105727);
}
export function multiply(a: int128, b: int128): int128 {
    return product<int128>(a, b, -170141183460469231731687303715884105728, 170141183460469231731687303715884105727);
}
export function divide(a: int128, b: int128): int128 {
    return quotient<int128>(a, b, -170141183460469231731687303715884105728);
}
export function remainder(a: int128, b: int128): int128 {
    return rest<int128>(a, b, -170141183460469231731687303715884105728);
}
export function negate(a: int128): int128 {
    return difference<int128>(0, a, -170141183460469231731687303715884105728, 170141183460469231731687303715884105727);
}
export function power(a: int128, n: uint32): int128 {
    return raised<int128>(a, n, -170141183460469231731687303715884105728, 170141183460469231731687303715884105727);
}
export function shiftLeft(a: int128, n: uint32): int128 {
    return shifted<int128>(
        a,
        n,
        128,
        -170141183460469231731687303715884105728,
        170141183460469231731687303715884105727,
    );
}

export function add(a: uint128, b: uint128): uint128 {
    return sum<uint128>(a, b, 0, 340282366920938463463374607431768211455);
}
export function subtract(a: uint128, b: uint128): uint128 {
    return difference<uint128>(a, b, 0, 340282366920938463463374607431768211455);
}
export function multiply(a: uint128, b: uint128): uint128 {
    return product<uint128>(a, b, 0, 340282366920938463463374607431768211455);
}
export function divide(a: uint128, b: uint128): uint128 {
    return quotient<uint128>(a, b, 0);
}
export function remainder(a: uint128, b: uint128): uint128 {
    return rest<uint128>(a, b, 0);
}
export function negate(a: uint128): uint128 {
    return difference<uint128>(0, a, 0, 340282366920938463463374607431768211455);
}
export function power(a: uint128, n: uint32): uint128 {
    return raised<uint128>(a, n, 0, 340282366920938463463374607431768211455);
}
export function shiftLeft(a: uint128, n: uint32): uint128 {
    return shifted<uint128>(a, n, 128, 0, 340282366920938463463374607431768211455);
}

// Compare in the source width. Omit every bound already proved by that width.

export function toInt8(a: int8): int8 {
    return a;
}
export function toInt8(a: uint8): int8 {
    requireFit(a <= 127);
    return int8(a);
}
export function toInt8(a: int16): int8 {
    requireFit(a >= -128 && a <= 127);
    return int8(a);
}
export function toInt8(a: uint16): int8 {
    requireFit(a <= 127);
    return int8(a);
}
export function toInt8(a: int32): int8 {
    requireFit(a >= -128 && a <= 127);
    return int8(a);
}
export function toInt8(a: uint32): int8 {
    requireFit(a <= 127);
    return int8(a);
}
export function toInt8(a: int64): int8 {
    requireFit(a >= -128 && a <= 127);
    return int8(a);
}
export function toInt8(a: uint64): int8 {
    requireFit(a <= 127);
    return int8(a);
}
export function toInt8(a: int128): int8 {
    requireFit(a >= -128 && a <= 127);
    return int8(a);
}
export function toInt8(a: uint128): int8 {
    requireFit(a <= 127);
    return int8(a);
}

export function toUint8(a: int8): uint8 {
    requireFit(a >= 0);
    return uint8(a);
}
export function toUint8(a: uint8): uint8 {
    return a;
}
export function toUint8(a: int16): uint8 {
    requireFit(a >= 0 && a <= 255);
    return uint8(a);
}
export function toUint8(a: uint16): uint8 {
    requireFit(a <= 255);
    return uint8(a);
}
export function toUint8(a: int32): uint8 {
    requireFit(a >= 0 && a <= 255);
    return uint8(a);
}
export function toUint8(a: uint32): uint8 {
    requireFit(a <= 255);
    return uint8(a);
}
export function toUint8(a: int64): uint8 {
    requireFit(a >= 0 && a <= 255);
    return uint8(a);
}
export function toUint8(a: uint64): uint8 {
    requireFit(a <= 255);
    return uint8(a);
}
export function toUint8(a: int128): uint8 {
    requireFit(a >= 0 && a <= 255);
    return uint8(a);
}
export function toUint8(a: uint128): uint8 {
    requireFit(a <= 255);
    return uint8(a);
}

export function toInt16(a: int8): int16 {
    return int16(a);
}
export function toInt16(a: uint8): int16 {
    return int16(a);
}
export function toInt16(a: int16): int16 {
    return a;
}
export function toInt16(a: uint16): int16 {
    requireFit(a <= 32767);
    return int16(a);
}
export function toInt16(a: int32): int16 {
    requireFit(a >= -32768 && a <= 32767);
    return int16(a);
}
export function toInt16(a: uint32): int16 {
    requireFit(a <= 32767);
    return int16(a);
}
export function toInt16(a: int64): int16 {
    requireFit(a >= -32768 && a <= 32767);
    return int16(a);
}
export function toInt16(a: uint64): int16 {
    requireFit(a <= 32767);
    return int16(a);
}
export function toInt16(a: int128): int16 {
    requireFit(a >= -32768 && a <= 32767);
    return int16(a);
}
export function toInt16(a: uint128): int16 {
    requireFit(a <= 32767);
    return int16(a);
}

export function toUint16(a: int8): uint16 {
    requireFit(a >= 0);
    return uint16(a);
}
export function toUint16(a: uint8): uint16 {
    return uint16(a);
}
export function toUint16(a: int16): uint16 {
    requireFit(a >= 0);
    return uint16(a);
}
export function toUint16(a: uint16): uint16 {
    return a;
}
export function toUint16(a: int32): uint16 {
    requireFit(a >= 0 && a <= 65535);
    return uint16(a);
}
export function toUint16(a: uint32): uint16 {
    requireFit(a <= 65535);
    return uint16(a);
}
export function toUint16(a: int64): uint16 {
    requireFit(a >= 0 && a <= 65535);
    return uint16(a);
}
export function toUint16(a: uint64): uint16 {
    requireFit(a <= 65535);
    return uint16(a);
}
export function toUint16(a: int128): uint16 {
    requireFit(a >= 0 && a <= 65535);
    return uint16(a);
}
export function toUint16(a: uint128): uint16 {
    requireFit(a <= 65535);
    return uint16(a);
}

export function toInt32(a: int8): int32 {
    return int32(a);
}
export function toInt32(a: uint8): int32 {
    return int32(a);
}
export function toInt32(a: int16): int32 {
    return int32(a);
}
export function toInt32(a: uint16): int32 {
    return int32(a);
}
export function toInt32(a: int32): int32 {
    return a;
}
export function toInt32(a: uint32): int32 {
    requireFit(a <= 2147483647);
    return int32(a);
}
export function toInt32(a: int64): int32 {
    requireFit(a >= -2147483648 && a <= 2147483647);
    return int32(a);
}
export function toInt32(a: uint64): int32 {
    requireFit(a <= 2147483647);
    return int32(a);
}
export function toInt32(a: int128): int32 {
    requireFit(a >= -2147483648 && a <= 2147483647);
    return int32(a);
}
export function toInt32(a: uint128): int32 {
    requireFit(a <= 2147483647);
    return int32(a);
}

export function toUint32(a: int8): uint32 {
    requireFit(a >= 0);
    return uint32(a);
}
export function toUint32(a: uint8): uint32 {
    return uint32(a);
}
export function toUint32(a: int16): uint32 {
    requireFit(a >= 0);
    return uint32(a);
}
export function toUint32(a: uint16): uint32 {
    return uint32(a);
}
export function toUint32(a: int32): uint32 {
    requireFit(a >= 0);
    return uint32(a);
}
export function toUint32(a: uint32): uint32 {
    return a;
}
export function toUint32(a: int64): uint32 {
    requireFit(a >= 0 && a <= 4294967295);
    return uint32(a);
}
export function toUint32(a: uint64): uint32 {
    requireFit(a <= 4294967295);
    return uint32(a);
}
export function toUint32(a: int128): uint32 {
    requireFit(a >= 0 && a <= 4294967295);
    return uint32(a);
}
export function toUint32(a: uint128): uint32 {
    requireFit(a <= 4294967295);
    return uint32(a);
}

export function toInt64(a: int8): int64 {
    return int64(a);
}
export function toInt64(a: uint8): int64 {
    return int64(a);
}
export function toInt64(a: int16): int64 {
    return int64(a);
}
export function toInt64(a: uint16): int64 {
    return int64(a);
}
export function toInt64(a: int32): int64 {
    return int64(a);
}
export function toInt64(a: uint32): int64 {
    return int64(a);
}
export function toInt64(a: int64): int64 {
    return a;
}
export function toInt64(a: uint64): int64 {
    requireFit(a <= 9223372036854775807);
    return int64(a);
}
export function toInt64(a: int128): int64 {
    requireFit(a >= -9223372036854775808 && a <= 9223372036854775807);
    return int64(a);
}
export function toInt64(a: uint128): int64 {
    requireFit(a <= 9223372036854775807);
    return int64(a);
}

export function toUint64(a: int8): uint64 {
    requireFit(a >= 0);
    return uint64(a);
}
export function toUint64(a: uint8): uint64 {
    return uint64(a);
}
export function toUint64(a: int16): uint64 {
    requireFit(a >= 0);
    return uint64(a);
}
export function toUint64(a: uint16): uint64 {
    return uint64(a);
}
export function toUint64(a: int32): uint64 {
    requireFit(a >= 0);
    return uint64(a);
}
export function toUint64(a: uint32): uint64 {
    return uint64(a);
}
export function toUint64(a: int64): uint64 {
    requireFit(a >= 0);
    return uint64(a);
}
export function toUint64(a: uint64): uint64 {
    return a;
}
export function toUint64(a: int128): uint64 {
    requireFit(a >= 0 && a <= 18446744073709551615);
    return uint64(a);
}
export function toUint64(a: uint128): uint64 {
    requireFit(a <= 18446744073709551615);
    return uint64(a);
}

export function toInt128(a: int8): int128 {
    return int128(a);
}
export function toInt128(a: uint8): int128 {
    return int128(a);
}
export function toInt128(a: int16): int128 {
    return int128(a);
}
export function toInt128(a: uint16): int128 {
    return int128(a);
}
export function toInt128(a: int32): int128 {
    return int128(a);
}
export function toInt128(a: uint32): int128 {
    return int128(a);
}
export function toInt128(a: int64): int128 {
    return int128(a);
}
export function toInt128(a: uint64): int128 {
    return int128(a);
}
export function toInt128(a: int128): int128 {
    return a;
}
export function toInt128(a: uint128): int128 {
    requireFit(a <= 170141183460469231731687303715884105727);
    return int128(a);
}

export function toUint128(a: int8): uint128 {
    requireFit(a >= 0);
    return uint128(a);
}
export function toUint128(a: uint8): uint128 {
    return uint128(a);
}
export function toUint128(a: int16): uint128 {
    requireFit(a >= 0);
    return uint128(a);
}
export function toUint128(a: uint16): uint128 {
    return uint128(a);
}
export function toUint128(a: int32): uint128 {
    requireFit(a >= 0);
    return uint128(a);
}
export function toUint128(a: uint32): uint128 {
    return uint128(a);
}
export function toUint128(a: int64): uint128 {
    requireFit(a >= 0);
    return uint128(a);
}
export function toUint128(a: uint64): uint128 {
    return uint128(a);
}
export function toUint128(a: int128): uint128 {
    requireFit(a >= 0);
    return uint128(a);
}
export function toUint128(a: uint128): uint128 {
    return a;
}
