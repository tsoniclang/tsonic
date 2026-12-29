import { fromBytes, toBytes } from "common:text";
function inRange(b: uint8, low: uint8, high: uint8): boolean {
    return b >= low && b <= high;
}

function isUnreserved(b: uint8): boolean {
    if (inRange(b, 0x41, 0x5a)) {
        return true;
    }
    if (inRange(b, 0x61, 0x7a)) {
        return true;
    }
    if (inRange(b, 0x30, 0x39)) {
        return true;
    }
    return (
        b === 0x2d ||
        b === 0x5f ||
        b === 0x2e ||
        b === 0x21 ||
        b === 0x7e ||
        b === 0x2a ||
        b === 0x27 ||
        b === 0x28 ||
        b === 0x29
    );
}

function hexDigit(value: uint8): uint8 {
    if (value < 10) {
        return 0x30 + value;
    }
    return 0x41 + (value - 10);
}

function hexValue(b: uint8): int32 {
    if (inRange(b, 0x30, 0x39)) {
        return int32(b - 0x30);
    }
    if (inRange(b, 0x41, 0x46)) {
        return int32(b - 0x41) + 10;
    }
    if (inRange(b, 0x61, 0x66)) {
        return int32(b - 0x61) + 10;
    }
    return -1;
}

export function encodeURIComponent(text: string): string {
    const source = text.toBytes();
    let result: uint8[] = [];
    for (let i: uint32 = 0; i < source.len(); i += 1) {
        const b = source[i];
        if (isUnreserved(b)) {
            result.push(b);
        } else {
            result.push(0x25);
            result.push(hexDigit(b >> 4));
            result.push(hexDigit(b & 0x0f));
        }
    }
    return componentText(result);
}

export function decodeURIComponent(text: string): string {
    const source = text.toBytes();
    let result: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.len()) {
        const b = source[i];
        if (b !== 0x25) {
            result.push(b);
            i += 1;
            continue;
        }
        if (source.len() - i < 3) {
            throw new Error("A percent escape is incomplete");
        }
        const high = hexValue(source[i + 1]);
        const low = hexValue(source[i + 2]);
        if (high < 0 || low < 0) {
            throw new Error("A percent escape has a non-hexadecimal digit");
        }
        result.push(uint8(high * 16 + low));
        i += 3;
    }
    return componentText(result);
}

function componentText(bytes: Slice<uint8>): string {
    const decoded = fromBytes(bytes);
    if (decoded === null) {
        throw new Error("The decoded bytes are not valid UTF-8");
    }
    return decoded;
}
