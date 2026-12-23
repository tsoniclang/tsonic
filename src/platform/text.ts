import type { ImplicitlyCopyable, uint32 } from "./core.js";
import { scalarAt, sliceUnits, startsAt, unitLength } from "./strings.js";

export function hasScalar(text: string, offset: uint32, expected: uint32): boolean {
    const value = scalarAt(text, offset);
    return value !== null && value === expected;
}

export class SourceText implements ImplicitlyCopyable {
    private readonly text: string;
    readonly byteLength: uint32;
    readonly length: uint32;

    constructor(text: string, byteLength: uint32) {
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

    content(): string {
        return this.text;
    }

    matches(start: uint32, end: uint32, expected: string): boolean {
        return start <= end && end <= this.length
            && end - start === unitLength(expected)
            && (start === this.length || this.scalarAt(start) !== null)
            && (end === this.length || this.scalarAt(end) !== null)
            && startsAt(this.text, start, expected);
    }
}
