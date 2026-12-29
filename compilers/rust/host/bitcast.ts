import { f32, f64 } from "std::primitive";

export function bits32(value: float32): uint32 {
    return f32.to_bits(value);
}
export function bits64(value: float64): uint64 {
    return f64.to_bits(value);
}
export function floatFrom32(value: uint32): float32 {
    return f32.from_bits(value);
}
export function floatFrom64(value: uint64): float64 {
    return f64.from_bits(value);
}
