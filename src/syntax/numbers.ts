import type { SourceCursor } from "../model/source.js";
import type { mut, uint32 } from "../platform/core.js";
import type { SourceText } from "../platform/text.js";
import { decimal, digit, identifierPart } from "./characters.js";

function digits(source: SourceText, cursor: mut<SourceCursor>, radix: uint32, previous: boolean): boolean {
    let valid = true;
    while (true) {
        const scalar = source.scalarAt(cursor.position());
        const value = digit(scalar);
        if (value !== null && value < radix) previous = true;
        else if (scalar === 0x5f) {
            if (!previous) valid = false;
            previous = false;
        } else return previous && valid;
        cursor.read();
    }
}

function base(prefix: uint32 | null): uint32 {
    if (prefix === 0x78 || prefix === 0x58) return 16;
    if (prefix === 0x6f || prefix === 0x4f) return 8;
    if (prefix === 0x62 || prefix === 0x42) return 2;
    return 10;
}

export function numberToken(source: SourceText, cursor: mut<SourceCursor>, first: uint32): "Integer" | "Float" | null {
    let next = source.scalarAt(cursor.position());
    const radix = first === 0x30 ? base(next) : 10;
    let floating = first === 0x2e;
    let valid = true;
    if (radix !== 10) {
        cursor.read();
        valid = digits(source, cursor, radix, false);
    } else {
        if (first === 0x30 && (decimal(next) || next === 0x5f)) valid = false;
        if (!digits(source, cursor, 10, !floating)) valid = false;
        next = source.scalarAt(cursor.position());
        if (!floating && next === 0x2e) {
            floating = true;
            cursor.read();
            next = source.scalarAt(cursor.position());
            if ((decimal(next) || next === 0x5f) && !digits(source, cursor, 10, false)) valid = false;
            next = source.scalarAt(cursor.position());
        }
        if (next === 0x65 || next === 0x45) {
            floating = true;
            cursor.read();
            next = source.scalarAt(cursor.position());
            if (next === 0x2b || next === 0x2d) cursor.read();
            if (!digits(source, cursor, 10, false)) valid = false;
        }
    }
    next = source.scalarAt(cursor.position());
    while (next !== null && identifierPart(next)) {
        valid = false;
        cursor.read();
        next = source.scalarAt(cursor.position());
    }
    if (!valid || next === 0x5c) return null;
    return floating ? "Float" : "Integer";
}
