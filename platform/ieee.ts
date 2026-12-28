// LLD 7 §6. Only bitcasts of equal width.
import { bitcast } from "std.memory";
import { NumericBits } from "./bits.js";

// A platform can keep a buffer in it. This one needs none.
export class FloatCodec {}

export function createFloatCodec(): FloatCodec { return new FloatCodec(); }

export function packFloat(_codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits {
    if (single) return new NumericBits(0, bitcast<uint32>(float32(value)));
    const bits = bitcast<uint64>(value);
    return new NumericBits(uint32(bits >>> 32), uint32(bits & 0xffff_ffff));
}

export function unpackFloat(_codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64 {
    return single ? float64(bitcast<float32>(bits.low)) : bitcast<float64>((uint64(bits.high) << 32) | uint64(bits.low));
}
