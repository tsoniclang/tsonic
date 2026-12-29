import {
    add,
    subtract,
    multiply,
    divide,
    remainder,
    negate,
    power,
    shiftLeft,
    toInt8,
    toUint128,
} from "common:checked";
function fails(f: () => void): void {
    try {
        f();
    } catch {
        return;
    }
    throw new Error("Expected failure");
}
export function main(): void {
    if (add(uint8(254), uint8(1)) !== 255 || subtract(int16(-1), int16(2)) !== -3) {
        throw new Error("Sum");
    }
    if (multiply(int32(-4), int32(-2)) !== 8 || divide(int32(-5), int32(2)) !== -2) {
        throw new Error("Product");
    }
    if (remainder(int8(-128), int8(-1)) !== 0 || power(int8(-128), 1) !== -128) {
        throw new Error("Minimum");
    }
    if (shiftLeft(int8(-1), 7) !== -128 || toUint128(int64(42)) !== 42) {
        throw new Error("Width");
    }
    fails(() => {
        add(uint128(340282366920938463463374607431768211455), uint128(1));
    });
    fails(() => {
        subtract(uint32(0), uint32(1));
    });
    fails(() => {
        multiply(int8(-128), int8(-1));
    });
    fails(() => {
        divide(int16(-32768), int16(-1));
    });
    fails(() => {
        negate(int8(-128));
    });
    fails(() => {
        power(uint8(2), 8);
    });
    fails(() => {
        shiftLeft(uint16(1), 16);
    });
    fails(() => {
        toInt8(uint32(128));
    });
    fails(() => {
        remainder(uint64(7), uint64(0));
    });
}
