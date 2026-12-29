import { fromBytes } from "../text";
// Owns IPv6 addresses: reading the text between the brackets and writing it in its shortest form.
import { hexDigit, hexValue } from "../text/hex";

class Reader {
    at: uint32;
    piece: uint32;
    compress: int32;
    address: uint32[8];

    constructor() {
        this.at = 0;
        this.piece = 0;
        this.compress = -1;
        this.address = [0, 0, 0, 0, 0, 0, 0, 0];
    }
}

function code(text: Slice<uint32>, at: uint32): uint32 {
    return at < text.len() ? text[at] : 0;
}

function isDecimal(c: uint32): boolean {
    return c >= char("0").code && c <= char("9").code;
}

// One number of the IPv4 tail, without leading zeros, or -1.
function decimal(text: Slice<uint32>, reader: mut<Reader>): int32 {
    let value: int32 = -1;
    while (reader.at < text.len() && isDecimal(text[reader.at])) {
        const digit = int32(text[reader.at] - char("0").code);
        if (value === 0) {
            return -1;
        }
        value = value < 0 ? digit : value * 10 + digit;
        if (value > 255) {
            return -1;
        }
        reader.at += 1;
    }
    return value;
}

function tail(text: Slice<uint32>, reader: mut<Reader>): boolean {
    if (reader.piece > 6) {
        return false;
    }
    let seen: uint32 = 0;
    while (reader.at < text.len()) {
        if (seen > 0) {
            if (text[reader.at] !== char(".").code || seen >= 4) {
                return false;
            }
            reader.at += 1;
        }
        const value = decimal(text, reader);
        if (value < 0) {
            return false;
        }
        reader.address[reader.piece] = reader.address[reader.piece] * 256 + uint32(value);
        seen += 1;
        if (seen === 2 || seen === 4) {
            reader.piece += 1;
        }
    }
    return seen === 4;
}

// One piece of up to four hexadecimal digits with what follows it, or the IPv4 tail.
function piece(text: Slice<uint32>, reader: mut<Reader>): boolean {
    const start = reader.at;
    let value: uint32 = 0;
    while (reader.at - start < 4 && hexValue(code(text, reader.at)) >= 0) {
        value = value * 16 + uint32(hexValue(text[reader.at]));
        reader.at += 1;
    }
    if (code(text, reader.at) === char(".").code) {
        if (reader.at === start) {
            return false;
        }
        reader.at = start;
        return tail(text, reader);
    }
    if (code(text, reader.at) === char(":").code) {
        reader.at += 1;
        if (reader.at >= text.len()) {
            return false;
        }
    } else if (reader.at < text.len()) {
        return false;
    }
    reader.address[reader.piece] = value;
    reader.piece += 1;
    return true;
}

function read(text: Slice<uint32>, reader: mut<Reader>): boolean {
    if (code(text, 0) === char(":").code) {
        if (code(text, 1) !== char(":").code) {
            return false;
        }
        reader.at = 2;
        reader.piece = 1;
        reader.compress = 1;
    }
    while (reader.at < text.len()) {
        if (reader.piece === 8) {
            return false;
        }
        if (text[reader.at] === char(":").code) {
            if (reader.compress >= 0) {
                return false;
            }
            reader.at += 1;
            reader.piece += 1;
            reader.compress = int32(reader.piece);
        } else if (!piece(text, reader)) {
            return false;
        }
    }
    return true;
}

// Moves the pieces after "::" to the end.
function spread(reader: mut<Reader>): boolean {
    if (reader.compress < 0) {
        return reader.piece === 8;
    }
    let swaps = reader.piece - uint32(reader.compress);
    let target: uint32 = 7;
    while (target !== 0 && swaps > 0) {
        reader.address.swap(target, uint32(reader.compress) + swaps - 1);
        target -= 1;
        swaps -= 1;
    }
    return true;
}

function addHex(out: mut<uint8[]>, value: uint32): void {
    let shift: uint32 = 12;
    while (shift > 0 && value >> shift === 0) {
        shift -= 4;
    }
    while (true) {
        const digit = hexDigit((value >> shift) & 15);
        out.push(digit >= 65 ? digit + 32 : digit);
        if (shift === 0) {
            return;
        }
        shift -= 4;
    }
}

// The first of the longest runs of two or more zero pieces, or 8.
function longestZeros(address: uint32[8]): uint32 {
    let best: uint32 = 8;
    let length: uint32 = 1;
    let i: uint32 = 0;
    while (i < 8) {
        let end = i;
        while (end < 8 && address[end] === 0) {
            end += 1;
        }
        if (end - i > length) {
            best = i;
            length = end - i;
        }
        i = end + 1;
    }
    return best;
}

function write(address: uint32[8]): string {
    const compress = longestZeros(address);
    let out: uint8[] = [];
    out.push(0x5b);
    let skipping = false;
    for (let i: uint32 = 0; i < 8; i += 1) {
        if (skipping && address[i] === 0) {
            continue;
        }
        skipping = false;
        if (i === compress) {
            if (i === 0) {
                out.push(0x3a);
            }
            out.push(0x3a);
            skipping = true;
            continue;
        }
        addHex(out, address[i]);
        if (i !== 7) {
            out.push(0x3a);
        }
    }
    out.push(0x5d);
    const text = fromBytes(out);
    if (text === null) {
        throw new Error("ERR_INVALID_URL: Invalid URL");
    }
    return text;
}

// The address with its brackets in the shortest form, or null.
export function parseIpv6(text: Slice<uint32>): string | null {
    let reader = new Reader();
    if (!read(text, reader) || !spread(reader)) {
        return null;
    }
    return write(reader.address);
}
