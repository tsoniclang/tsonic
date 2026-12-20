import type { uint32 } from "../platform/core.js";
import { unicodeContinue, unicodeStart } from "../platform/unicode.js";

export function decimal(scalar: uint32 | null): boolean {
    return scalar !== null && scalar >= 0x30 && scalar <= 0x39;
}

export function digit(scalar: uint32 | null): uint32 | null {
    if (scalar === null) return null;
    if (scalar >= 0x30 && scalar <= 0x39) return scalar - 0x30;
    if (scalar >= 0x41 && scalar <= 0x46) return scalar - 0x41 + 10;
    if (scalar >= 0x61 && scalar <= 0x66) return scalar - 0x61 + 10;
    return null;
}

function asciiStart(scalar: uint32): boolean {
    return (scalar >= 0x41 && scalar <= 0x5a)
        || (scalar >= 0x61 && scalar <= 0x7a)
        || scalar === 0x5f || scalar === 0x24;
}

export function identifierStart(scalar: uint32): boolean {
    if (scalar < 0x80) return asciiStart(scalar);
    return unicodeStart(scalar);
}

export function identifierPart(scalar: uint32): boolean {
    if (scalar < 0x80) return asciiStart(scalar) || decimal(scalar);
    return scalar === 0x200c || scalar === 0x200d || unicodeContinue(scalar);
}
