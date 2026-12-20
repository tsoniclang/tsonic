import type { float64, mut, uint32 } from "./core.js";
import { Wide } from "./wide.js";

export class FloatCodec {
    readonly #bytes = new DataView(new ArrayBuffer(8));

    unpack(this: mut<FloatCodec>, high: uint32, low: uint32, single: boolean): float64 {
        if (single) {
            this.#bytes.setUint32(0, low);
            return this.#bytes.getFloat32(0);
        }
        this.#bytes.setUint32(0, high);
        this.#bytes.setUint32(4, low);
        return this.#bytes.getFloat64(0);
    }

    pack(this: mut<FloatCodec>, value: float64, single: boolean): Wide {
        if (single) {
            this.#bytes.setFloat32(0, value);
            return Wide.of(this.#bytes.getUint32(0));
        }
        this.#bytes.setFloat64(0, value);
        return Wide.words(this.#bytes.getUint32(0), this.#bytes.getUint32(4));
    }
}
