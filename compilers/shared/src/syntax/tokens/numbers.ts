import { base, digit } from "../../base/text/digits.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";
import { decimal, identifierPart } from "./characters.js";

function digits(source: SourceText, cursor: mut<SourceCursor>, radix: uint32, initialDigit: boolean): boolean {
    let previous = initialDigit;
    let valid = true;
    while (true) {
        const scalar = source.scalarAt(cursor.position());
        const value = digit(scalar);
        if (value !== null && value < radix) {
            previous = true;
        } else if (scalar !== null && scalar === 0x5f) {
            if (!previous) {
                valid = false;
            }
            previous = false;
        } else {
            return previous && valid;
        }
        cursor.read();
    }
}

export function floatingToken(source: SourceText, cursor: mut<SourceCursor>, first: uint32): boolean | null {
    let next = source.scalarAt(cursor.position());
    const radix: uint32 = first === 0x30 ? base(next) : 10;
    let floating = first === 0x2e;
    let valid = true;
    if (radix !== 10) {
        cursor.read();
        valid = digits(source, cursor, radix, false);
    } else {
        if (first === 0x30 && next !== null && (decimal(next) || next === 0x5f)) {
            valid = false;
        }
        if (!digits(source, cursor, 10, !floating)) {
            valid = false;
        }
        next = source.scalarAt(cursor.position());
        if (!floating && next !== null && next === 0x2e) {
            floating = true;
            cursor.read();
            next = source.scalarAt(cursor.position());
            if (next !== null && (decimal(next) || next === 0x5f) && !digits(source, cursor, 10, false)) {
                valid = false;
            }
            next = source.scalarAt(cursor.position());
        }
        if (next !== null && (next === 0x65 || next === 0x45)) {
            floating = true;
            cursor.read();
            next = source.scalarAt(cursor.position());
            if (next !== null && (next === 0x2b || next === 0x2d)) {
                cursor.read();
            }
            if (!digits(source, cursor, 10, false)) {
                valid = false;
            }
        }
    }
    next = source.scalarAt(cursor.position());
    while (next !== null && identifierPart(next)) {
        valid = false;
        cursor.read();
        next = source.scalarAt(cursor.position());
    }
    if (!valid || (next !== null && next === 0x5c)) {
        return null;
    }
    return floating;
}
