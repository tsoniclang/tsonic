import { has, numberAt, rowOf } from "../base/scalar-rows.js";
import type { mut, uint32 } from "../platform/core.js";
import { scalarAt, startsAt } from "../platform/strings.js";
import { appendScalar, createText, finishText, type TextPieces } from "../platform/unicode.js";
import { casedRows, ignoredRows, lowerGroups, lowerRows, upperGroups, upperRows } from "./letter-rows.js";

const lastSigma: uint32 = 0x3c2;
const smallSigma: uint32 = 0x3c3;
const largeSigma: uint32 = 0x3a3;

// What one letter becomes if it becomes one letter.
function changed(rows: string, scalar: uint32): uint32 {
    const row = rowOf(rows, 12, scalar);
    if (row === null) return scalar;
    const distance = numberAt(rows, row + 6, 1);
    const offset = scalar - numberAt(rows, row, 4);
    if (offset % distance !== 0 || offset / distance >= numberAt(rows, row + 4, 2)) return scalar;
    const amount = numberAt(rows, row + 8, 4);
    return startsAt(rows, row + 7, "-") ? scalar - amount : scalar + amount;
}

// Writes what a letter becomes if it becomes several.
function several(output: mut<TextPieces>, groups: string, scalar: uint32): boolean {
    const row = rowOf(groups, 16, scalar);
    if (row === null || numberAt(groups, row, 4) !== scalar) return false;
    for (let place: uint32 = 4; place < 16; place += 4) {
        const next = numberAt(groups, row + place, 4);
        if (next !== 0) appendScalar(output, next);
    }
    return true;
}

// Where the character before this place begins. The place is not the beginning of the text.
export function before(text: string, offset: uint32): uint32 {
    return scalarAt(text, offset - 1) === null ? offset - 2 : offset - 1;
}

// How many units of UTF-16 a character has.
export function width(scalar: uint32): uint32 { return scalar < 0x10000 ? 1 : 2; }

// Whether a letter with case stands before this place. What the property Case_Ignorable has does not count.
function follows(text: string, start: uint32, cased: string, ignored: string): boolean {
    let offset = start;
    while (offset > 0) {
        offset = before(text, offset);
        const scalar = scalarAt(text, offset);
        if (scalar === null) return false;
        if (!has(ignored, scalar)) return has(cased, scalar);
    }
    return false;
}

function precedes(text: string, start: uint32, cased: string, ignored: string): boolean {
    let offset = start;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return false;
        if (!has(ignored, scalar)) return has(cased, scalar);
        offset += width(scalar);
    }
}

export function upperText(text: string): string {
    const rows = upperRows;
    const groups = upperGroups;
    let output = createText();
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return finishText(output);
        if (!several(output, groups, scalar)) appendScalar(output, changed(rows, scalar));
        offset += width(scalar);
    }
}

export function lowerText(text: string): string {
    const rows = lowerRows;
    const groups = lowerGroups;
    const cased = casedRows;
    const ignored = ignoredRows;
    let output = createText();
    let offset: uint32 = 0;
    while (true) {
        const scalar = scalarAt(text, offset);
        if (scalar === null) return finishText(output);
        if (scalar === largeSigma) {
            const last = follows(text, offset, cased, ignored) && !precedes(text, offset + 1, cased, ignored);
            appendScalar(output, last ? lastSigma : smallSigma);
        } else if (!several(output, groups, scalar)) appendScalar(output, changed(rows, scalar));
        offset += width(scalar);
    }
}
