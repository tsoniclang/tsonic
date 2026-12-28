function invalid(text: string, a: Position, b: Position): void {
    try {
        text.slice(a, b);
    } catch (e) { return; }
    throw new Error("invalid range");
}

function codeAt(position: Position, expected: uint32): boolean {
    const actual = position.code;
    return actual !== null && actual === expected;
}

export function main(): void {
    const text = "a\x00😀e\u0301";
    const zero = text.start.next() ?? text.end;
    const face = zero.next() ?? text.end;
    const e = face.next() ?? text.end;
    const mark = e.next() ?? text.end;
    if (!codeAt(text.start, 97) || !codeAt(zero, 0) || !codeAt(face, 0x1f600)) throw new Error("scalar");
    if (!codeAt(e, 101) || !codeAt(mark, 0x301) || (mark.next() ?? text.start) !== text.end) throw new Error("next");
    if (text.end.code !== null || text.end.next() !== null) throw new Error("end");
    if (text.slice(zero, e) !== "\x00😀" || text.slice(e, text.end) !== "e\u0301") throw new Error("part");
    if (text.slice(text.end, text.end) !== "") throw new Error("empty");
    invalid(text, face, zero);
    const other = "other";
    invalid(text, other.start, text.end);
}
