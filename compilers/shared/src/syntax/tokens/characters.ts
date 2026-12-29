import { has } from "../../base/text/scalar-rows.js";
import type { uint32 } from "../../platform/core.js";
import { nameParts, nameStarts } from "./name-rows.js";

export function decimal(scalar: uint32 | null): boolean {
    return scalar !== null && scalar >= 0x30 && scalar <= 0x39;
}

function asciiStart(scalar: uint32): boolean {
    return (
        (scalar >= 0x41 && scalar <= 0x5a) || (scalar >= 0x61 && scalar <= 0x7a) || scalar === 0x5f || scalar === 0x24
    );
}

export function identifierStart(scalar: uint32): boolean {
    if (scalar < 0x80) {
        return asciiStart(scalar);
    }
    return has(nameStarts, scalar);
}

export function identifierPart(scalar: uint32): boolean {
    if (scalar < 0x80) {
        return asciiStart(scalar) || decimal(scalar);
    }
    return has(nameParts, scalar);
}
