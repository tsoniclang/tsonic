// Owns hexadecimal digits and percent escapes, for URI and URL operations.

export function hexDigit(value: uint32): uint8 {
    if (value < 10) {
        return uint8(48 + value);
    }
    return uint8(55 + value);
}

export function hexValue(c: uint32): int32 {
    if (c >= char("0").code && c <= char("9").code) {
        return int32(c - char("0").code);
    }
    if (c >= char("A").code && c <= char("F").code) {
        return int32(c - char("A").code) + 10;
    }
    if (c >= char("a").code && c <= char("f").code) {
        return int32(c - char("a").code) + 10;
    }
    return -1;
}

// Appends %XX with upper-case digits.
export function addEscape(out: mut<uint8[]>, value: uint8): void {
    out.push(0x25);
    out.push(hexDigit(uint32(value >> 4)));
    out.push(hexDigit(uint32(value & 0x0f)));
}

// The byte that the escape at source[at] stands for, or -1 if there is no % with two hexadecimal digits.
export function escapedByte(source: Slice<uint8>, at: uint32): int32 {
    if (source.len() - at < 3 || source[at] !== 0x25) {
        return -1;
    }
    const high = hexValue(uint32(source[at + 1]));
    const low = hexValue(uint32(source[at + 2]));
    if (high < 0 || low < 0) {
        return -1;
    }
    return high * 16 + low;
}
