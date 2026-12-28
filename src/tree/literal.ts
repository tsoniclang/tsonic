import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Type } from "./type.js";

export class Literal implements ImplicitlyCopyable {
    readonly type: Type;
    readonly high: uint32;
    readonly low: uint32;

    constructor(type: Type, high: uint32, low: uint32) {
        this.type = type;
        this.high = high;
        this.low = low;
    }
}

export class Character implements ImplicitlyCopyable {
    readonly scalar: uint32;
    constructor(scalar: uint32) { this.scalar = scalar; }
}
