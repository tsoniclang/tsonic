// LLD 7 §6. The shared codec fixes the width in both directions.
import { bitcast } from "std.memory";

export function bits32(value: float32): uint32 {
    return bitcast<uint32>(value);
}
export function bits64(value: float64): uint64 {
    return bitcast<uint64>(value);
}
export function floatFrom32(bits: uint32): float32 {
    return bitcast<float32>(bits);
}
export function floatFrom64(bits: uint64): float64 {
    return bitcast<float64>(bits);
}
