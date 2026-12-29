import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class TextLiteral implements ImplicitlyCopyable {
    readonly value: string;

    constructor(value: string) {
        this.value = value;
    }
}

export class TruthLiteral implements ImplicitlyCopyable {
    readonly value: boolean;

    constructor(value: boolean) {
        this.value = value;
    }
}

// The bits of an integer of 64 bits. In Mojo the literal has no type of its own.
export class IntegerLiteral implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    readonly signed: boolean;

    constructor(high: uint32, low: uint32, signed: boolean) {
        this.high = high;
        this.low = low;
        this.signed = signed;
    }
}

// A finite number from its IEEE bits. A single uses only the low word.
export class FloatLiteral implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    readonly single: boolean;

    constructor(high: uint32, low: uint32, single: boolean) {
        this.high = high;
        this.low = low;
        this.single = single;
    }
}

class AbsentLiteral implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) {
        this.text = text;
    }
}

export type { AbsentLiteral };

export const absent = new AbsentLiteral("None");
