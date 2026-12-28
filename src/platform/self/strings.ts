// Compiler text is already valid. Only the host chooses the units of a position.
import { atUnit, unitOffset } from "./units.js";

export function validLabel(text: string): boolean { return !text.isEmpty; }
export function unitLength(text: string): uint32 { return unitOffset(text, text.end); }

export function scalarAt(text: string, offset: uint32): uint32 | null {
    const at = atUnit(text, offset);
    return at === null ? null : at.code;
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    if (start > end) return null;
    const first = atUnit(text, start);
    const last = atUnit(text, end);
    if (first === null || last === null) return null;
    return text.slice(first, last);
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    if (expected.isEmpty) return start <= unitLength(text);
    const at = atUnit(text, start);
    return at !== null && at.after(expected) !== null;
}

export function findUnits(text: string, part: string, start: uint32): uint32 | null {
    if (part.isEmpty) return null;
    const count = unitLength(text);
    let index = start;
    while (index < count) {
        const at = atUnit(text, index);
        if (at !== null) {
            const found = text.find(part, at);
            return found === null ? null : unitOffset(text, found);
        }
        index += 1;
    }
    return null;
}

export function lastUnits(text: string, part: string): uint32 | null {
    if (part.isEmpty) return null;
    const found = text.findLast(part);
    return found === null ? null : unitOffset(text, found);
}
