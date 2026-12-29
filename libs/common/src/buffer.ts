import { byteCount, characterCount, end, endsWith, fromBytes, isEmpty, offset16, toBytes } from "./text";
import { encodingName } from "./text/encoding";
import { decodeBuffer, encodeBytes } from "./text/base64";
import { Utf8State, addUtf8, decodeUtf8, finishUtf8, replacement } from "./text/utf8";

export const maximumTextLength: uint32 = 4294967295;
export const maximumBufferLength: uint64 = 4294967295;

export function isAsciiBytes(data: Slice<uint8>): boolean {
    for (const b of data) {
        if (b > 127) {
            return false;
        }
    }
    return true;
}

export function isUtf8Bytes(data: Slice<uint8>): boolean {
    return fromBytes(data) !== null;
}

export function byteLengthText(text: string, encoding: string): uint32 {
    const name = encodingName(encoding);
    if (name === "ascii" || name === "latin1") {
        return text.characterCount();
    }
    if (name === "utf16le") {
        return text.offset16(text.end()) * 2;
    }
    if (name === "hex") {
        return text.byteCount() / 2;
    }
    if (name === "base64" || name === "base64url") {
        const padding: uint32 = text.endsWith("==") ? 2 : text.endsWith("=") ? 1 : 0;
        return uint32((uint64(text.byteCount() - padding) * 3) / 4);
    }
    return text.byteCount();
}

function hex(c: uint32): uint32 {
    if (c >= 48 && c <= 57) {
        return c - 48;
    }
    const lower = c | 32;
    if (lower >= 97 && lower <= 102) {
        return lower - 87;
    }
    return 16;
}

function unit(out: mut<uint8[]>, code: uint32): void {
    out.push(uint8(code));
    out.push(uint8(code >> 8));
}

function emit(out: mut<uint8[]>, code: uint32, name: string, transcode: boolean): void {
    if (name === "utf16le") {
        if (code < 0x10000) {
            unit(out, code);
        } else {
            unit(out, 0xd800 + ((code - 0x10000) >> 10));
            unit(out, 0xdc00 + (code & 1023));
        }
    } else if (name === "utf8") {
        addUtf8(out, code);
    } else {
        const limit: uint32 = name === "ascii" ? 127 : 255;
        out.push(transcode && code > limit ? 63 : uint8(code));
    }
}

export function encodeText(text: string, encoding: string): uint8[] {
    const name = encodingName(encoding);
    if (name === "base64" || name === "base64url") {
        return decodeBuffer(text);
    }
    if (name === "utf8" || name.isEmpty()) {
        return text.toBytes();
    }
    let out: uint8[] = [];
    if (name === "hex") {
        let first: uint32 = 16;
        for (const c of text) {
            const digit = hex(c.code);
            if (digit === 16) {
                break;
            }
            if (first === 16) {
                first = digit;
            } else {
                out.push(uint8(first * 16 + digit));
                first = 16;
            }
        }
    } else {
        for (const code of text) {
            emit(out, code.code, name, false);
        }
    }
    return move(out);
}

function utf8(data: Slice<uint8>, strict: boolean): string {
    const text = fromBytes(data);
    if (text !== null) {
        return text;
    }
    if (strict) {
        throw new Error("U_INVALID_CHAR_FOUND: invalid UTF-8 source");
    }
    let state = new Utf8State();
    let bytes: uint8[] = [];
    decodeUtf8(state, data, false, bytes);
    finishUtf8(state, false, bytes);
    return fromBytes(bytes) ?? "";
}

function read(data: Slice<uint8>, at: uint32): uint32 {
    return uint32(data[at]) | (uint32(data[at + 1]) << 8);
}

function utf16(data: Slice<uint8>, to: string, strict: boolean, out: mut<uint8[]>): void {
    if (data.len() === 1 && strict) {
        throw new Error("U_INVALID_CHAR_FOUND: incomplete UTF-16LE source");
    }
    let i: uint32 = 0;
    while (data.len() - i >= 2) {
        let c = read(data, i);
        i += 2;
        if (c >= 0xd800 && c <= 0xdbff && data.len() - i >= 2) {
            const low = read(data, i);
            if (low >= 0xdc00 && low <= 0xdfff) {
                c = 0x10000 + (c - 0xd800) * 1024 + low - 0xdc00;
                i += 2;
            }
        }
        if (c >= 0xd800 && c <= 0xdfff) {
            if (strict) {
                throw new Error("U_INVALID_CHAR_FOUND: invalid UTF-16LE source");
            }
            c = replacement;
        }
        emit(out, c, to, true);
    }
    if (i !== data.len() && to === "utf16le") {
        emit(out, replacement, to, true);
    }
}

function valid(name: string): boolean {
    return name === "utf8" || name === "utf16le" || name === "ascii" || name === "latin1";
}

export function transcodeBytes(data: Slice<uint8>, source: string, destination: string): uint8[] {
    if (data.len() === 0) {
        return [];
    }
    const from = encodingName(source);
    const to = encodingName(destination);
    if (!valid(from) || !valid(to)) {
        throw new Error("U_ILLEGAL_ARGUMENT_ERROR: unsupported transcoding");
    }
    let out: uint8[] = [];
    if (from === "utf8") {
        const text = utf8(data, to === "utf16le");
        for (const c of text) {
            emit(out, c.code, to, true);
        }
    } else if (from === "utf16le") {
        utf16(data, to, to === "utf8", out);
    } else {
        for (const b of data) {
            const c = from === "ascii" && b > 127 && to !== "utf16le" ? replacement : uint32(b);
            emit(out, c, to, true);
        }
    }
    return move(out);
}

function hexDigit(value: uint8): uint8 {
    return value < 10 ? 48 + value : 87 + value;
}

function decode(data: Slice<uint8>, name: string): string {
    if (name === "base64" || name === "base64url") {
        return encodeBytes(data, name === "base64url");
    }
    if (name === "utf8" || name.isEmpty()) {
        return utf8(data, false);
    }
    let out: uint8[] = [];
    if (name === "utf16le") {
        utf16(data, "utf8", false, out);
    } else if (name === "hex") {
        for (const byte of data) {
            out.push(hexDigit(byte >> 4));
            out.push(hexDigit(byte & 15));
        }
    } else {
        for (const byte of data) {
            addUtf8(out, uint32(name === "ascii" ? byte & 127 : byte));
        }
    }
    return fromBytes(out) ?? "";
}

export function decodeBytes(data: Slice<uint8>, encoding: string): string {
    return decode(data, encodingName(encoding));
}

export class NativeDecoder {
    private name: string;
    private state: Utf8State;
    private carry: uint8[];

    constructor(encoding: string) {
        this.name = encodingName(encoding);
        this.state = new Utf8State();
        this.carry = [];
    }

    read(this: mut<NativeDecoder>, data: Slice<uint8>, final: boolean): string {
        if (this.name === "utf8" || this.name.isEmpty()) {
            let out: uint8[] = [];
            decodeUtf8(this.state, data, false, out);
            if (final) {
                finishUtf8(this.state, false, out);
            }
            return fromBytes(out) ?? "";
        }
        if (this.name !== "base64" && this.name !== "base64url" && this.name !== "utf16le") {
            return decode(data, this.name);
        }
        const bytes = [...this.carry, ...data];
        let end = bytes.len();
        if (!final) {
            if (this.name === "utf16le") {
                end -= end % 2;
                if (end >= 2 && (bytes[end - 1] & 0xfc) === 0xd8) {
                    end -= 2;
                }
            } else {
                end -= end % 3;
            }
        }
        this.carry = [...bytes.slice(end)];
        return decode(bytes.slice(0, end), this.name);
    }
}
