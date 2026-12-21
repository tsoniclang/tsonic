import { type int32, isUint32, type uint32 } from "./core.js";

export function validLabel(text: string): boolean {
    return typeof text === "string" && text.length > 0 && text.isWellFormed();
}

export function compareText(left: string, right: string): int32 {
    if (left === right) return 0;
    return left < right ? -1 : 1;
}

export function unitLength(text: string): uint32 {
    return text.length;
}

export function scalarAt(text: string, offset: uint32): uint32 | null {
    if (!isUint32(offset)) return null;
    const scalar = text.codePointAt(offset);
    if (scalar === undefined || (scalar >= 0xdc00 && scalar <= 0xdfff)) return null;
    return scalar;
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    if (!isUint32(start) || !isUint32(end) || start > end || end > text.length
        || (start < text.length && scalarAt(text, start) === null)
        || (end < text.length && scalarAt(text, end) === null)) return null;
    return text.slice(start, end);
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    return text.startsWith(expected, start);
}
