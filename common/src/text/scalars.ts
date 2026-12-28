// Unicode scalar order, independent of the code units used by the platform.
export function compare(left: string, right: string): int32 {
    let a = left.start;
    let b = right.start;
    while (true) {
        const x = a.code;
        const y = b.code;
        if (x === null) return y === null ? 0 : -1;
        if (y === null) return 1;
        if (x < y) return -1;
        if (x > y) return 1;
        a = a.next() ?? left.end;
        b = b.next() ?? right.end;
    }
}

export function whiteSpace(code: uint32): boolean {
    return (code >= 9 && code <= 13) || code === 32 || code === 0x85 ||
        code === 0xA0 || code === 0x1680 || (code >= 0x2000 && code <= 0x200A) ||
        code === 0x2028 || code === 0x2029 || code === 0x202F || code === 0x205F || code === 0x3000;
}

export function trim(text: string): string {
    let first = text.start;
    let last = text.end;
    while (first !== last) {
        const value = first.code;
        if (value === null || !whiteSpace(value)) break;
        first = first.next() ?? last;
    }
    while (last !== first) {
        const prior = last.previous();
        if (prior === null) break;
        const value = prior.code;
        if (value === null || !whiteSpace(value)) break;
        last = prior;
    }
    if (first === text.start && last === text.end) return text;
    return text.slice(first, last);
}
