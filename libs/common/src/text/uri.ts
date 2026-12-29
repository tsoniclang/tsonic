import { fromBytes, toBytes } from "../text";
import { addEscape, escapedByte, hexDigit, hexValue } from "./hex";
import { addUtf8 } from "./utf8";
import { leadSurrogate, pairedCharacter, trailSurrogate } from "./utf16";

function isLetterOrDigit(c: uint32): boolean {
    return (
        (c >= char("a").code && c <= char("z").code) ||
        (c >= char("A").code && c <= char("Z").code) ||
        (c >= char("0").code && c <= char("9").code)
    );
}

// The characters that have a meaning in a URI, which encodeURI and decodeURI leave as they are.
function isReserved(c: uint32): boolean {
    return (
        c === char(";").code ||
        c === char(",").code ||
        c === char("/").code ||
        c === char("?").code ||
        c === char(":").code ||
        c === char("@").code ||
        c === char("&").code ||
        c === char("=").code ||
        c === char("+").code ||
        c === char("$").code ||
        c === char("#").code
    );
}

function isMark(c: uint32): boolean {
    return (
        c === char("-").code ||
        c === char("_").code ||
        c === char(".").code ||
        c === char("!").code ||
        c === char("~").code ||
        c === char("*").code ||
        c === char("'").code ||
        c === char("(").code ||
        c === char(")").code
    );
}

function textOf(bytes: Slice<uint8>): string {
    const text = fromBytes(bytes);
    if (text === null) {
        throw new Error("URI malformed");
    }
    return text;
}

export function encodeURI(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    for (const b of source) {
        const c = uint32(b);
        if (isLetterOrDigit(c) || isMark(c) || isReserved(c)) {
            out.push(b);
        } else {
            addEscape(out, b);
        }
    }
    return textOf(out);
}

export function decodeURI(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.len()) {
        if (source[i] !== 0x25) {
            out.push(source[i]);
            i += 1;
            continue;
        }
        const value = escapedByte(source, i);
        if (value < 0) {
            throw new Error("URI malformed");
        }
        if (value < 128 && isReserved(uint32(value))) {
            for (const b of source.slice(i, i + 3)) {
                out.push(b);
            }
        } else {
            out.push(uint8(value));
        }
        i += 3;
    }
    return textOf(out);
}

function addUnitEscape(out: mut<uint8[]>, unit: uint32): void {
    out.push(0x25);
    out.push(0x75);
    out.push(hexDigit(unit >> 12));
    out.push(hexDigit((unit >> 8) & 0x0f));
    out.push(hexDigit((unit >> 4) & 0x0f));
    out.push(hexDigit(unit & 0x0f));
}

export function escape(text: string): string {
    let out: uint8[] = [];
    for (const c of text) {
        if (
            isLetterOrDigit(c.code) ||
            c.code === char("@").code ||
            c.code === char("*").code ||
            c.code === char("_").code ||
            c.code === char("+").code ||
            c.code === char("-").code ||
            c.code === char(".").code ||
            c.code === char("/").code
        ) {
            out.push(uint8(c.code));
        } else if (c.code < 256) {
            addEscape(out, uint8(c.code));
        } else if (c.code < 0x10000) {
            addUnitEscape(out, c.code);
        } else {
            addUnitEscape(out, leadSurrogate(c.code));
            addUnitEscape(out, trailSurrogate(c.code));
        }
    }
    return textOf(out);
}

class Unit {
    readonly value: uint32;
    readonly length: uint32;

    constructor(value: uint32, length: uint32) {
        this.value = value;
        this.length = length;
    }
}

// The unit of UTF-16 that the old escape at source[at] stands for, or null if there is none.
function unitAt(source: Slice<uint8>, at: uint32): Unit | null {
    if (source.len() - at >= 6 && source[at] === 0x25 && source[at + 1] === 0x75) {
        let value: uint32 = 0;
        for (const b of source.slice(at + 2, at + 6)) {
            const digit = hexValue(uint32(b));
            if (digit < 0) {
                return null;
            }
            value = value * 16 + uint32(digit);
        }
        return new Unit(value, 6);
    }
    const byte = escapedByte(source, at);
    if (byte < 0) {
        return null;
    }
    return new Unit(uint32(byte), 3);
}

// What is no escape stays. An escape of half a surrogate pair without the other half is an error, because a text holds
// whole characters only.
export function unescape(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.len()) {
        const unit = unitAt(source, i);
        if (unit === null) {
            out.push(source[i]);
            i += 1;
            continue;
        }
        let c = unit.value;
        i += unit.length;
        if (c >= 0xd800 && c <= 0xdfff) {
            const next = i < source.len() ? unitAt(source, i) : null;
            if (c >= 0xdc00 || next === null || next.value < 0xdc00 || next.value > 0xdfff) {
                throw new Error("URI malformed");
            }
            c = pairedCharacter(c, next.value);
            i += next.length;
        }
        addUtf8(out, c);
    }
    return textOf(out);
}
