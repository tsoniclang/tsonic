import { NumericBits } from "@platform/bits";
import { createFloatCodec, unpackFloat } from "@platform/ieee";

export function concat(a: string, b: string): string { return a + b; }
export function decimal(value: uint32): string { return `${value}`; }

export function binaryDigits(high: uint32, low: uint32, single: boolean): string {
    let codec = createFloatCodec();
    const value = unpackFloat(codec, new NumericBits(high, low), single);
    return `${value}`;
}

export function integerDigits(high: uint32, low: uint32, signed: boolean): string {
    const value = (uint64(high) << 32) | uint64(low);
    if (signed && high >= 0x8000_0000) return `-${(~value) + 1}`;
    return `${value}`;
}
