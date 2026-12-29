// Owns windows-1252, the encoding that the labels latin1 and ascii name in the Encoding Standard.
import { addUtf8 } from "./utf8";

// The characters of the bytes 0x80 to 0x9F. Every other byte has its own number.
function special(b: uint8): uint32 {
    const rows: uint32[32] = [
        0x20ac, 0x81, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x8d,
        0x017d, 0x8f, 0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a,
        0x0153, 0x9d, 0x017e, 0x0178,
    ];
    return rows[uint32(b - 0x80)];
}

export function decodeWindows1252(input: Slice<uint8>, out: mut<uint8[]>): void {
    for (const b of input) {
        if (b >= 0x80 && b <= 0x9f) {
            addUtf8(out, special(b));
        } else {
            addUtf8(out, uint32(b));
        }
    }
}
