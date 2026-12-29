// The host supplies only the equal-width reinterpretations.
import { bits32, bits64, floatFrom32, floatFrom64 } from "./bitcast.js";
import { NumericBits } from "./bits.js";

// A platform can keep a buffer in it. This one needs none.
export class FloatCodec {}

export function createFloatCodec(): FloatCodec {
    return new FloatCodec();
}

export function packFloat(_codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits {
    if (single) {
        return new NumericBits(0, 0, 0, bits32(float32(value)));
    }
    const bits = bits64(value);
    return new NumericBits(0, 0, uint32(bits >>> 32), uint32(bits & 0xffff_ffff));
}

export function unpackFloat(_codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64 {
    return single ? float64(floatFrom32(bits.word3)) : floatFrom64((uint64(bits.word2) << 32) | uint64(bits.word3));
}
