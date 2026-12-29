import { NumericBits } from "@platform/bits";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Type } from "./type.js";

export class Literal implements ImplicitlyCopyable {
    readonly type: Type;
    readonly bits: NumericBits;

    constructor(type: Type, bits: NumericBits) {
        this.type = type;
        this.bits = bits;
    }
}

export function smallLiteral(type: Type, value: uint32): Literal {
    return new Literal(type, new NumericBits(0, 0, 0, value));
}

export class Character implements ImplicitlyCopyable {
    readonly scalar: uint32;
    constructor(scalar: uint32) {
        this.scalar = scalar;
    }
}
