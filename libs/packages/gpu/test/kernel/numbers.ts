import { bfloat16 } from "lang:numbers";
import { Float8, Gpu, Int4x2 } from "gpu:core";
import {
    abs,
    ceil,
    cos,
    exp,
    exp2,
    floor,
    fma,
    log,
    log2,
    log10,
    max,
    min,
    pow,
    rsqrt,
    sin,
    sqrt,
    tanh,
    trunc,
} from "gpu:math";

function ordinary(x: float32): boolean {
    return (
        sqrt(x) === 2 &&
        rsqrt(x) === 0.5 &&
        exp(x - 4) === 1 &&
        exp2(x) === 16 &&
        abs(log(x - 3)) < 0.00001 &&
        abs(log2(x) - 2) < 0.00001 &&
        abs(log10(x + 6) - 1) < 0.00001 &&
        sin(x - 4) === 0 &&
        cos(x - 4) === 1 &&
        tanh(x - 4) === 0 &&
        abs(tanh(x) - 0.9993293) < 0.000001 &&
        abs(tanh(-x) + 0.9993293) < 0.000001 &&
        tanh(x * 100) === 1 &&
        abs(tanh(x * 0.000000001) - x * 0.000000001) < 1e-14 &&
        abs(pow(x, 2) - 16) < 0.00001 &&
        fma(x, 2, -1) === 7 &&
        floor(x + 0.5) === 4 &&
        ceil(x + 0.5) === 5 &&
        trunc(-x - 0.5) === -4 &&
        min(x, 2) === 2 &&
        max(x, 2) === 4
    );
}

function doublePrecision(x: float64): boolean {
    return (
        sqrt(x) === 4 &&
        rsqrt(x) === 0.25 &&
        exp(x - 16) === 1 &&
        exp2(x - 12) === 16 &&
        abs(log(x - 15)) < 1e-12 &&
        abs(log2(x) - 4) < 1e-12 &&
        abs(log10(x + 84) - 2) < 1e-12 &&
        sin(x - 16) === 0 &&
        cos(x - 16) === 1 &&
        abs(tanh(x / 16) - 0.7615941559557649) < 1e-12 &&
        abs(pow(x, 0.5) - 4) < 1e-12 &&
        fma(x, 2, -1) === 31 &&
        floor(x - 0.000000001) === 15 &&
        ceil(x + 0.000000001) === 17 &&
        trunc(-x + 0.000000001) === -15
    );
}

function packing(bits: uint8): boolean {
    const pair = new Int4x2(bits);
    const low = pair.low();
    const high = pair.high();
    if (low < -8 || low > 7 || high < -8 || high > 7 || Int4x2.from(low, high).bits !== bits) {
        return false;
    }
    const value = new Float8(bits).value();
    if ((bits & 127) === 127) {
        return value !== value;
    }
    return Float8.from(value).bits === bits;
}

function cpu(): void {
    for (let n: uint32 = 0; n < 256; n += 1) {
        if (!packing(uint8(n))) {
            throw new Error("byte conversion");
        }
    }
    if (new Float8(1).value() !== 0.001953125 || new Float8(254).value() !== -448) {
        throw new Error("limits");
    }
    if (Float8.from(1.0625).value() !== 1 || Float8.from(1.1875).value() !== 1.25) {
        throw new Error("even tie");
    }
    if (Float8.from(-1000).bits !== 254 || Float8.from(-0.0).bits !== 128) {
        throw new Error("saturation and sign");
    }
    const small: float16 = 2;
    const short: bfloat16 = 2;
    if (sqrt(small) !== 1.4140625 || sqrt(short) !== 1.4140625) {
        throw new Error("small square root");
    }
    if (!ordinary(4) || min(int32(5), -1) !== -1 || abs(int8(-7)) !== 7) {
        throw new Error("arithmetic");
    }
    if (!doublePrecision(16)) {
        throw new Error("double precision");
    }
}

export async function main(): Task<void> {
    cpu();
    const gpu = await Gpu.first();
    if (gpu === null) {
        return;
    }
    const values = gpu.empty<uint32>(256);
    gpu.each(values.count, at => {
        const ok = packing(uint8(at.index)) && ordinary(4) && doublePrecision(16);
        at.set(values, ok ? uint32(1) : uint32(0));
    });
    const observed = await values.read();
    for (const value of observed) {
        if (value !== 1) {
            throw new Error("device arithmetic");
        }
    }
}
