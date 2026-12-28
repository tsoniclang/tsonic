// LLD 7 §6. Source literals denote the exact value after widening.
import { bitcast } from "std.memory";

export function concat(a: string, b: string): string { return a + b; }
export function decimal(value: uint32): string { return `${value}`; }

function words(high: uint32, low: uint32): uint64 {
    return (uint64(high) << 32) | uint64(low);
}

export function binaryDigits(high: uint32, low: uint32, single: boolean): string {
    const value = single ? float64(bitcast<float32>(low)) : bitcast<float64>(words(high, low));
    return `${value}`;
}

export function integerDigits(high: uint32, low: uint32, signed: boolean): string {
    const bits = words(high, low);
    return signed ? `${bitcast<int64>(bits)}` : `${bits}`;
}
