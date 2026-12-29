import type { DerivedBuffer } from "./crypto.js";

export declare class Buffer {
    private constructor();
    static from(value: DerivedBuffer): Uint8Array;
}
