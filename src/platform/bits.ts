import type { ImplicitlyCopyable, uint32 } from "./core.js";

export class NumericBits implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;

    constructor(high: uint32, low: uint32) {
        this.high = high;
        this.low = low;
    }
}
