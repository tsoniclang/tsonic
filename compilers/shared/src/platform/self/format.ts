// Widen only after decoding the exact source bits.
import { NumericBits } from "@platform/bits";
import { createFloatCodec, unpackFloat } from "@platform/ieee";

export function concat(a: string, b: string): string {
    return a + b;
}
export function decimal(value: uint32): string {
    return `${value}`;
}

export function binaryDigits(high: uint32, low: uint32, single: boolean): string {
    let codec = createFloatCodec();
    const value = unpackFloat(codec, new NumericBits(0, 0, high, low), single);
    return `${value}`;
}

export function integerDigits(high: uint32, low: uint32, signed: boolean): string {
    const bits = (uint64(high) << 32) | uint64(low);
    return signed ? `${int64(bits)}` : `${bits}`;
}
