export function toBytes(this: string): uint8[] {
    let bytes: uint8[] = [];
    for (const scalar of this) {
        const code = scalar.code;
        if (code < 0x80) {
            bytes.push(uint8(code));
            continue;
        }
        if (code < 0x800) {
            bytes.push(uint8(0xc0 | (code >> 6)));
        } else {
            if (code < 0x10000) {
                bytes.push(uint8(0xe0 | (code >> 12)));
            } else {
                bytes.push(uint8(0xf0 | (code >> 18)));
                bytes.push(uint8(0x80 | ((code >> 12) & 0x3f)));
            }
            bytes.push(uint8(0x80 | ((code >> 6) & 0x3f)));
        }
        bytes.push(uint8(0x80 | (code & 0x3f)));
    }
    return move(bytes);
}

export function fromBytes(data: Slice<uint8>): string | null {
    let text = "";
    let left: uint32 = 0;
    let code: uint32 = 0;
    let minimum: uint32 = 0;
    for (const byte of data) {
        if (left !== 0) {
            if (byte < 0x80 || byte > 0xbf) {
                return null;
            }
            code = (code << 6) | uint32(byte & 0x3f);
            left -= 1;
        } else if (byte < 0x80) {
            text += `${char(uint32(byte))}`;
            continue;
        } else if (byte >= 0xc2 && byte <= 0xdf) {
            code = uint32(byte & 0x1f);
            minimum = 0x80;
            left = 1;
        } else if (byte >= 0xe0 && byte <= 0xef) {
            code = uint32(byte & 0x0f);
            minimum = 0x800;
            left = 2;
        } else if (byte >= 0xf0 && byte <= 0xf4) {
            code = uint32(byte & 0x07);
            minimum = 0x10000;
            left = 3;
        } else {
            return null;
        }
        if (left === 0) {
            if (code < minimum || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
                return null;
            }
            text += `${char(code)}`;
        }
    }
    return left === 0 ? text : null;
}
