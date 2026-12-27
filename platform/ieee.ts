// The bits of a float.
import { NumericBits } from "@platform/bits";

declare function doubleBits(value: float64): uint64;
declare function singleBits(value: float64): uint32;
declare function doubleFrom(bits: uint64): float64;
declare function singleFrom(bits: uint32): float64;

// A platform can keep a buffer in it. This one needs none.
export class FloatCodec {}

export function createFloatCodec(): FloatCodec { return new FloatCodec(); }

export function packFloat(_codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits {
    if (single) return new NumericBits(0, singleBits(value));
    const bits = doubleBits(value);
    return new NumericBits(uint32(bits >>> 32), uint32(bits & 0xffff_ffff));
}

export function unpackFloat(_codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64 {
    return single ? singleFrom(bits.low) : doubleFrom((uint64(bits.high) << 32) | uint64(bits.low));
}
