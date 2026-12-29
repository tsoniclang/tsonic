import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import { primaryStrength, unaryStrength } from "./precedence.js";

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

// Every integer of up to 32 bits.
export class IntegerLiteral implements ImplicitlyCopyable {
    readonly negative: boolean;
    readonly magnitude: uint32;

    constructor(negative: boolean, magnitude: uint32) {
        this.negative = negative;
        this.magnitude = magnitude;
    }
}

// A bigint, from the bits of a 64-bit integer.
export class WideLiteral implements ImplicitlyCopyable {
    readonly high: uint32;
    readonly low: uint32;
    readonly signed: boolean;

    constructor(high: uint32, low: uint32, signed: boolean) {
        this.high = high;
        this.low = low;
        this.signed = signed;
    }
}

// A number, from its IEEE bits. A single uses only the low word.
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

// A pattern between slashes, and its flags in the order of the alphabet.
export class PatternLiteral implements ImplicitlyCopyable {
    readonly text: string;
    readonly flags: string;

    constructor(text: string, flags: string) {
        this.text = text;
        this.flags = flags;
    }
}

class Keyword implements ImplicitlyCopyable {
    readonly text: string;
    readonly strength: uint32;

    constructor(text: string, strength: uint32) {
        this.text = text;
        this.strength = strength;
    }
}

export type { Keyword };

export const keywordNull = new Keyword("null", primaryStrength);
// Marks a place whose value was moved out.
export const keywordEmpty = new Keyword("void 0", unaryStrength);
// The new object, in a constructor.
export const keywordThis = new Keyword("this", primaryStrength);
