// The compiler indexes UTF-16 units. All Tsonic texts are well-formed.
export function validLabel(text: string): boolean { return !text.isEmpty; }
export function unitLength(text: string): uint32 { return text.offset16(text.end); }

export function scalarAt(text: string, offset: uint32): uint32 | null {
    const at = text.at16(offset);
    return at === null ? null : at.code;
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    if (start > end) return null;
    const first = text.at16(start);
    const last = text.at16(end);
    if (first === null || last === null) return null;
    return text.slice(first, last);
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    if (expected.isEmpty) return true;
    const first = text.at16(start);
    return first !== null && first.after(expected) !== null;
}

export function findUnits(text: string, part: string, start: uint32): uint32 | null {
    if (part.isEmpty || start >= unitLength(text)) return null;
    // A nonempty scalar string cannot begin in the second half of a pair.
    const first = text.at16(start) ?? text.at16(start + 1);
    if (first === null) return null;
    const found = text.find(part, first);
    return found === null ? null : text.offset16(found);
}

export function lastUnits(text: string, part: string): uint32 | null {
    if (part.isEmpty) return null;
    const found = text.findLast(part);
    return found === null ? null : text.offset16(found);
}
