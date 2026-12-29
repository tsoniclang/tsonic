import { BitConverter } from "System";

export function bits32(value: float32): uint32 {
    return BitConverter.SingleToUInt32Bits(value);
}
export function bits64(value: float64): uint64 {
    return BitConverter.DoubleToUInt64Bits(value);
}
export function floatFrom32(value: uint32): float32 {
    return BitConverter.UInt32BitsToSingle(value);
}
export function floatFrom64(value: uint64): float64 {
    return BitConverter.UInt64BitsToDouble(value);
}
