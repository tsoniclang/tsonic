import { scalarText } from "./units";

// Whole texts from their parts. A target can supply its own operation.
export function joined(parts: Slice<string>, separator: string): string {
    let result = "";
    let first = true;
    for (const part of parts) {
        if (!first) {
            result += separator;
        }
        result += part;
        first = false;
    }
    return result;
}

// Strict UTF-8 accepts a leading BOM as an ordinary scalar.
export function decode(bytes: Slice<uint8>): string | null {
    let text = "";
    let at: uint32 = 0;
    while (at < bytes.len()) {
        const first = uint32(bytes[at]);
        const width: uint32 =
            first < 0x80 ? 1 : first < 0xc2 ? 0 : first < 0xe0 ? 2 : first < 0xf0 ? 3 : first < 0xf5 ? 4 : 0;
        if (width === 0 || width > bytes.len() - at) {
            return null;
        }
        const marked: uint32 = 0x7f >> width;
        let code = width === 1 ? first : first & marked;
        for (let i: uint32 = 1; i < width; i += 1) {
            const next = uint32(bytes[at + i]);
            if ((next & 0xc0) !== 0x80) {
                return null;
            }
            code = (code << 6) | (next & 0x3f);
        }
        const least: uint32 = width === 4 ? 0x10000 : width === 3 ? 0x800 : 0;
        if (code < least || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
            return null;
        }
        text += scalarText(code);
        at += width;
    }
    return text;
}
