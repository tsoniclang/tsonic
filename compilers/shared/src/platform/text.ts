import type { borrow, owned, ImplicitlyCopyable, uint32 } from "./core.js";
import { scalarAt, sliceUnits, startsAt, unitLength } from "./strings.js";

// How many units a character has in a text of the platform, in UTF-16 and in UTF-8.
export function unitWidth(scalar: uint32): uint32 {
    if (scalar < 0x80) {
        return 1;
    }
    return unitLength(scalar < 0x800 ? "\u0080" : scalar < 0x10000 ? "\u0800" : "\u{10000}");
}

export function width16(scalar: uint32): uint32 {
    return scalar < 0x10000 ? 1 : 2;
}

// Whether the texts of the platform have units of UTF-16. An offset is then the same inside and outside.
export function usesUtf16(): boolean {
    const first: uint32 = 0x80;
    return unitWidth(first) === width16(first);
}

// A column of a source map counts UTF-16 even when this compiler works in bytes.
export function length16(text: string): uint32 {
    if (usesUtf16()) {
        return unitLength(text);
    }
    let offset: uint32 = 0;
    let length: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            return length;
        }
        offset += unitWidth(scalar);
        length += width16(scalar);
    }
}

export function width8(scalar: uint32): uint32 {
    return scalar < 0x80 ? 1 : scalar < 0x800 ? 2 : scalar < 0x10000 ? 3 : 4;
}

export function hasScalar(text: string, offset: uint32, expected: uint32): boolean {
    const value = scalarAt(text, offset);
    return value !== null && value === expected;
}

const firstHalf: uint32 = 0xd800;
const lastHalf: uint32 = 0xdfff;

// The size in UTF-8, by which every source is counted. Null if it has half of a pair.
export function byteLength(text: string): uint32 | null {
    let bytes: uint32 = 0;
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) {
            return offset === unitLength(text) ? bytes : null;
        }
        if (scalar >= firstHalf && scalar <= lastHalf) {
            return null;
        }
        bytes += width8(scalar);
        offset += unitWidth(scalar);
    }
}

export class SourceText implements ImplicitlyCopyable {
    private readonly text: string;
    readonly byteLength: uint32;
    readonly length: uint32;

    constructor(text: owned<string>, byteLength: uint32) {
        this.text = text;
        this.byteLength = byteLength;
        this.length = unitLength(text);
    }

    scalarAt(offset: uint32): uint32 | null {
        return scalarAt(this.text, offset);
    }

    hasScalar(offset: uint32, expected: uint32): boolean {
        return hasScalar(this.text, offset, expected);
    }

    slice(start: uint32, end: uint32): string | null {
        return sliceUnits(this.text, start, end);
    }

    content(): borrow<string, this> {
        return this.text;
    }

    matches(start: uint32, end: uint32, expected: string): boolean {
        return (
            start <= end &&
            end <= this.length &&
            end - start === unitLength(expected) &&
            (start === this.length || this.scalarAt(start) !== null) &&
            (end === this.length || this.scalarAt(end) !== null) &&
            startsAt(this.text, start, expected)
        );
    }
}
