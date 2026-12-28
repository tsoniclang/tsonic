import { BitConverter } from "System";

function half(bits: uint16): void {
    const value = BitConverter.UInt16BitsToHalf(bits);
    if (BitConverter.HalfToUInt16Bits(value) !== bits) throw new Error("half");
}

function single(bits: uint32): void {
    const value = BitConverter.UInt32BitsToSingle(bits);
    if (BitConverter.SingleToUInt32Bits(value) !== bits) throw new Error("single");
}

function wide(bits: uint64): void {
    const value = BitConverter.UInt64BitsToDouble(bits);
    if (BitConverter.DoubleToUInt64Bits(value) !== bits) throw new Error("double");
}

export function main(): void {
    half(0x8000);
    half(1);
    half(0x7e11);
    single(0x80000000);
    single(1);
    single(0x7fc00011);
    wide(0x8000000000000000);
    wide(1);
    wide(0x7ff8000000000011);
}
