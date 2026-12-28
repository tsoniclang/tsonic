export { encodeURIComponent, decodeURIComponent } from "./uri/component";
import { addEscape, escapedByte, hexDigit, hexValue } from "common:text/hex";
import { addUtf8 } from "./text/utf8";
import { leadSurrogate, pairedCharacter, trailSurrogate } from "common:text/utf16";

function isLetterOrDigit(c: uint32): boolean {
    return (c >= "a".code && c <= "z".code) || (c >= "A".code && c <= "Z".code) || (c >= "0".code && c <= "9".code);
}

// The characters that have a meaning in a URI, which encodeURI and decodeURI leave as they are.
function isReserved(c: uint32): boolean {
    return c === ";".code || c === ",".code || c === "/".code || c === "?".code || c === ":".code || c === "@".code
        || c === "&".code || c === "=".code || c === "+".code || c === "$".code || c === "#".code;
}

function isMark(c: uint32): boolean {
    return c === "-".code || c === "_".code || c === ".".code || c === "!".code || c === "~".code || c === "*".code
        || c === "'".code || c === "(".code || c === ")".code;
}

function textOf(bytes: Slice<uint8>): string {
    const text = string.fromBytes(bytes);
    if (text === null) throw new Error("URI malformed");
    return text;
}

export function encodeURI(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    for (const b of source) {
        const c = uint32(b);
        if (isLetterOrDigit(c) || isMark(c) || isReserved(c)) out.add(b);
        else addEscape(out, b);
    }
    return textOf(out);
}

export function decodeURI(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.count) {
        if (source[i] !== 0x25) {
            out.add(source[i]);
            i += 1;
            continue;
        }
        const value = escapedByte(source, i);
        if (value < 0) throw new Error("URI malformed");
        if (value < 128 && isReserved(uint32(value))) {
            for (const b of source.slice(i, i + 3)) out.add(b);
        } else {
            out.add(uint8(value));
        }
        i += 3;
    }
    return textOf(out);
}

function addUnitEscape(out: mut<uint8[]>, unit: uint32): void {
    out.add(0x25);
    out.add(0x75);
    out.add(hexDigit(unit >> 12));
    out.add(hexDigit((unit >> 8) & 0x0F));
    out.add(hexDigit((unit >> 4) & 0x0F));
    out.add(hexDigit(unit & 0x0F));
}

export function escape(text: string): string {
    let out: uint8[] = [];
    for (const c of text) {
        if (isLetterOrDigit(c) || c === "@".code || c === "*".code || c === "_".code || c === "+".code
            || c === "-".code || c === ".".code || c === "/".code) {
            out.add(uint8(c));
        } else if (c < 256) {
            addEscape(out, uint8(c));
        } else if (c < 0x10000) {
            addUnitEscape(out, c);
        } else {
            addUnitEscape(out, leadSurrogate(c));
            addUnitEscape(out, trailSurrogate(c));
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
    if (source.count - at >= 6 && source[at] === 0x25 && source[at + 1] === 0x75) {
        let value: uint32 = 0;
        for (const b of source.slice(at + 2, at + 6)) {
            const digit = hexValue(uint32(b));
            if (digit < 0) return null;
            value = value * 16 + uint32(digit);
        }
        return new Unit(value, 6);
    }
    const byte = escapedByte(source, at);
    if (byte < 0) return null;
    return new Unit(uint32(byte), 3);
}

// What is no escape stays. An escape of half a surrogate pair without the other half is an error, because a text holds
// whole characters only.
export function unescape(text: string): string {
    const source = text.toBytes();
    let out: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.count) {
        const unit = unitAt(source, i);
        if (unit === null) {
            out.add(source[i]);
            i += 1;
            continue;
        }
        let c = unit.value;
        i += unit.length;
        if (c >= 0xD800 && c <= 0xDFFF) {
            const next = i < source.count ? unitAt(source, i) : null;
            if (c >= 0xDC00 || next === null || next.value < 0xDC00 || next.value > 0xDFFF) {
                throw new Error("URI malformed");
            }
            c = pairedCharacter(c, next.value);
            i += next.length;
        }
        addUtf8(out, c);
    }
    return textOf(out);
}
