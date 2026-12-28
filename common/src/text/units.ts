import { Position } from "lang:text";

export function characterCount(text: string): uint32 {
    let count: uint32 = 0;
    for (const scalar of text) count += 1;
    return count;
}

export function utf8Width(code: uint32): uint32 {
    if (code < 0x80) return 1;
    if (code < 0x800) return 2;
    if (code < 0x10000) return 3;
    return 4;
}

export function byteCount(text: string): uint32 {
    let count: uint32 = 0;
    for (const scalar of text) count += utf8Width(scalar.code);
    return count;
}

function utf16Width(code: uint32): uint32 {
    return code < 0x10000 ? 1 : 2;
}

export function at16(text: string, index: uint32): Position | null {
    let rest = index;
    let at = text.start;
    while (rest !== 0) {
        const value = at.code;
        if (value === null) return null;
        const width = utf16Width(value);
        if (width > rest) return null;
        rest -= width;
        at = at.next() ?? text.end;
    }
    return at;
}

export function offset16(text: string, at: Position): uint32 {
    let position = text.start;
    // Compare with the argument once. Equal text can have different backing storage.
    if (at === position) return 0;
    let units: uint32 = 0;
    let cursor = at;
    while (true) {
        const prior = cursor.previous();
        if (prior === null) return units;
        units += utf16Width(prior.code ?? 0);
        cursor = prior;
    }
}
