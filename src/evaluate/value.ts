import type { NumericKind } from "../model/core.js";
import type { NumericBits } from "../types/numbers.js";

export class ConstantText {
    readonly kind: "Text" = "Text";
    readonly value: string;
    constructor(value: string) { this.value = value; }
}

export class ConstantNumber {
    readonly kind: "Number" = "Number";
    readonly domain: NumericKind;
    readonly bits: NumericBits;

    constructor(domain: NumericKind, bits: NumericBits) {
        this.domain = domain;
        this.bits = bits;
    }
}

export type ScalarValue = ConstantNumber | ConstantText | boolean | "Absence";
