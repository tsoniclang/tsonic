// LLD 7 §6. A unit of the source text on Mojo is one UTF-8 byte.
export function validLabel(text: string): boolean { return !text.isEmpty; }
export function unitLength(text: string): uint32 { return text.offset8(text.end); }

export function scalarAt(text: string, offset: uint32): uint32 | null {
    const at = text.at8(offset);
    return at === null ? null : at.code;
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    if (start > end) return null;
    const first = text.at8(start);
    const last = text.at8(end);
    if (first === null || last === null) return null;
    return text.slice(first, last);
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    if (expected.isEmpty) return start <= unitLength(text);
    const at = text.at8(start);
    return at !== null && at.after(expected) !== null;
}

export function findUnits(text: string, part: string, start: uint32): uint32 | null {
    if (part.isEmpty) return null;
    const count = unitLength(text);
    let index = start;
    while (index < count) {
        const at = text.at8(index);
        if (at !== null) {
            const found = text.find(part, at);
            return found === null ? null : text.offset8(found);
        }
        index += 1;
    }
    return null;
}

export function lastUnits(text: string, part: string): uint32 | null {
    if (part.isEmpty) return null;
    const found = text.findLast(part);
    return found === null ? null : text.offset8(found);
}
