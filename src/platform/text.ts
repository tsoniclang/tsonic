import { type int32, isUint32, type uint32 } from "./core.js";

export function validLabel(text: string): boolean {
    return typeof text === "string" && text.length > 0 && text.isWellFormed();
}

export function compareText(left: string, right: string): int32 {
    if (left === right) return 0;
    return left < right ? -1 : 1;
}

export class SourceText {
    private readonly text: string;
    readonly byteLength: uint32;
    readonly length: uint32;

    private constructor(text: string, byteLength: uint32) {
        this.text = text;
        this.byteLength = byteLength;
        this.length = text.length;
    }

    static decode(bytes: Uint8Array, byteLimit: uint32): SourceText | "invalid-utf8" | "text-limit" {
        if (!isUint32(byteLimit)) throw new RangeError("Invalid source byte limit");
        const size = bytes.byteLength;
        if (size > byteLimit) return "text-limit";
        const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
        try {
            const text = decoder.decode(bytes);
            if (text.length === 0xffff_ffff) return "text-limit";
            return new SourceText(text, size);
        } catch (error) {
            if (error instanceof TypeError) return "invalid-utf8";
            if (error instanceof RangeError) return "text-limit";
            throw error;
        }
    }

    scalarAt(offset: uint32): uint32 | null {
        if (!isUint32(offset)) return null;
        const scalar = this.text.codePointAt(offset);
        if (scalar === undefined || (scalar >= 0xdc00 && scalar <= 0xdfff)) return null;
        return scalar;
    }

    slice(start: uint32, end: uint32): string | null {
        if (!isUint32(start) || !isUint32(end) || start > end || end > this.length
            || (start < this.length && this.scalarAt(start) === null)
            || (end < this.length && this.scalarAt(end) === null)) return null;
        return this.text.slice(start, end);
    }

    content(): string {
        return this.text;
    }

    matches(start: uint32, end: uint32, expected: string): boolean {
        return isUint32(start) && isUint32(end) && end <= this.length && end - start === expected.length
            && (start === this.length || this.scalarAt(start) !== null)
            && (end === this.length || this.scalarAt(end) !== null)
            && this.text.startsWith(expected, start);
    }
}
