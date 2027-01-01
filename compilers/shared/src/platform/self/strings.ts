// Compiler text is already valid. Only the host chooses the units of a position.
import { code, after, end, find, findLast, slice } from "common:text";
import { atUnit, unitOffset } from "./units.js";

export function validLabel(text: string): boolean {
    return text !== "";
}
export function unitLength(text: string): uint32 {
    return unitOffset(text, end(text));
}

export function scalarAt(text: string, offset: uint32): uint32 | null {
    const at = atUnit(text, offset);
    return at === null ? null : code(text, at);
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    if (start > end) {
        return null;
    }
    const first = atUnit(text, start);
    const last = atUnit(text, end);
    if (first === null || last === null) {
        return null;
    }
    return slice(text, first, last);
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    if (expected === "") {
        return start <= unitLength(text);
    }
    const at = atUnit(text, start);
    return at !== null && after(text, at, expected) !== null;
}

export function findUnits(text: string, part: string, start: uint32): uint32 | null {
    if (part === "") {
        return null;
    }
    const count = unitLength(text);
    let index = start;
    while (index < count) {
        const at = atUnit(text, index);
        if (at !== null) {
            const found = find(text, part, at);
            return found === null ? null : unitOffset(text, found);
        }
        index += 1;
    }
    return null;
}

export function lastUnits(text: string, part: string): uint32 | null {
    if (part === "") {
        return null;
    }
    const found = findLast(text, part);
    return found === null ? null : unitOffset(text, found);
}
