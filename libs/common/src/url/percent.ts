import { fromBytes } from "../text";
// Owns the percent-encode sets of the URL Standard.
import { addEscape, escapedByte } from "../text/hex";
import { addUtf8, decodeUtf8, finishUtf8, Utf8State } from "../text/utf8";

export const controlSet: int32 = 0;
export const fragmentSet: int32 = 1;
export const querySet: int32 = 2;
export const specialQuerySet: int32 = 3;
export const pathSet: int32 = 4;
export const userinfoSet: int32 = 5;
export const formSet: int32 = 6;

function inQuery(c: uint32): boolean {
    return c === 0x20 || c === 0x22 || c === 0x23 || c === 0x3C || c === 0x3E;
}

function inPath(c: uint32): boolean {
    return inQuery(c) || c === 0x3F || c === 0x5E || c === 0x60 || c === 0x7B || c === 0x7D;
}

function inUserinfo(c: uint32): boolean {
    return inPath(c) || c === 0x2F || c === 0x3A || c === 0x3B || c === 0x3D || c === 0x40
        || (c >= 0x5B && c <= 0x5D) || c === 0x7C;
}

// The form set keeps only letters, digits and * - . _
function inForm(c: uint32): boolean {
    return inUserinfo(c) || (c >= 0x24 && c <= 0x29) || c === 0x2B || c === 0x2C || c === 0x7E || c === 0x21;
}

function isEncoded(c: uint32, set: int32): boolean {
    if (c < 0x20 || c > 0x7E) {return true;}
    if (set === controlSet) {return false;}
    if (set === fragmentSet) {return c === 0x20 || c === 0x22 || c === 0x3C || c === 0x3E || c === 0x60;}
    if (set === querySet) {return inQuery(c);}
    if (set === specialQuerySet) {return inQuery(c) || c === 0x27;}
    if (set === pathSet) {return inPath(c);}
    if (set === userinfoSet) {return inUserinfo(c);}
    return inForm(c);
}

// Appends a character, as UTF-8 and escaped if it is in the set.
export function addEncoded(out: mut<uint8[]>, c: uint32, set: int32): void {
    if (!isEncoded(c, set)) {
        out.push(uint8(c));
        return;
    }
    let bytes: uint8[] = [];
    addUtf8(bytes, c);
    for (const b of bytes) {addEscape(out, b);}
}

export function textOfBytes(bytes: Slice<uint8>): string {
    const text = fromBytes(bytes);
    if (text === null) {throw new Error("ERR_INVALID_URL: Invalid URL");}
    return text;
}

export function encodeText(text: string, set: int32): string {
    let out: uint8[] = [];
    for (const c of text) {addEncoded(out, c.code, set);}
    return textOfBytes(out);
}

export function percentBytes(source: Slice<uint8>): uint8[] {
    let bytes: uint8[] = [];
    let i: uint32 = 0;
    while (i < source.len()) {
        const value = escapedByte(source, i);
        if (value < 0) {
            bytes.push(source[i]);
            i += 1;
        } else {
            bytes.push(uint8(value));
            i += 3;
        }
    }
    return move(bytes);
}

// Undo escapes and decode UTF-8, replacing invalid input with U+FFFD.
export function decodeText(source: Slice<uint8>): string {
    const bytes = percentBytes(source);
    let state = new Utf8State();
    let out: uint8[] = [];
    decodeUtf8(state, bytes, false, out);
    finishUtf8(state, false, out);
    return textOfBytes(out);
}
