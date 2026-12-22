import type { uint32 } from "../platform/core.js";

export function digit(scalar: uint32 | null): uint32 | null {
    if (scalar === null) return null;
    if (scalar >= 0x30 && scalar <= 0x39) return scalar - 0x30;
    if (scalar >= 0x41 && scalar <= 0x46) return scalar - 0x41 + 10;
    if (scalar >= 0x61 && scalar <= 0x66) return scalar - 0x61 + 10;
    return null;
}

export function base(prefix: uint32 | null): uint32 {
    if (prefix === null) return 10;
    if (prefix === 0x78 || prefix === 0x58) return 16;
    if (prefix === 0x6f || prefix === 0x4f) return 8;
    if (prefix === 0x62 || prefix === 0x42) return 2;
    return 10;
}
