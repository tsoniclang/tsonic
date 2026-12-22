import { NumericBits } from "./bits.js";
import type { float64, mut } from "./core.js";

class FloatCodec {
    readonly #bytes = new DataView(new ArrayBuffer(8));

    private constructor() {}

    static createFloatCodec(): FloatCodec {
        return new FloatCodec();
    }

    static unpackFloat(codec: mut<FloatCodec>, bits: NumericBits, single: boolean): float64 {
        const bytes = codec.#bytes;
        if (single) {
            bytes.setUint32(0, bits.low);
            return bytes.getFloat32(0);
        }
        bytes.setUint32(0, bits.high);
        bytes.setUint32(4, bits.low);
        return bytes.getFloat64(0);
    }

    static packFloat(codec: mut<FloatCodec>, value: float64, single: boolean): NumericBits {
        const bytes = codec.#bytes;
        if (single) {
            bytes.setFloat32(0, value);
            return new NumericBits(0, bytes.getUint32(0));
        }
        bytes.setFloat64(0, value);
        return new NumericBits(bytes.getUint32(0), bytes.getUint32(4));
    }
}

export type { FloatCodec };
export const createFloatCodec = FloatCodec.createFloatCodec;
export const packFloat = FloatCodec.packFloat;
export const unpackFloat = FloatCodec.unpackFloat;
