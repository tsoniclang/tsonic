import { ImplicitlyCopyable } from "lang:capabilities";
import { Position } from "lang:text";

export function after(at: Position, part: string): Position | null {
    let cursor = at;
    for (const scalar of part) {
        const current = cursor.code;
        if (current === null || current !== scalar.code) return null;
        cursor = cursor.next() ?? cursor;
    }
    return cursor;
}

export function startsWith(text: string, part: string): boolean {
    return after(text.start, part) !== null;
}

export function endsWith(text: string, part: string): boolean {
    let a = text.end;
    let b = part.end;
    while (true) {
        const left = a.previous();
        const right = b.previous();
        if (right === null) return true;
        if (left === null || (left.code ?? 0) !== (right.code ?? 0)) return false;
        a = left;
        b = right;
    }
}

class Hit implements ImplicitlyCopyable {
    readonly start: Position;
    readonly end: Position;

    constructor(start: Position, end: Position) {
        this.start = start;
        this.end = end;
    }
}

class Needle {
    private readonly codes: uint32[];
    private readonly prefixes: uint32[];

    constructor(text: string) {
        let codes: uint32[] = [];
        let prefixes: uint32[] = [];
        let length: uint32 = 0;
        for (const code of text) {
            while (length !== 0 && codes[length] !== code.code) length = prefixes[length - 1];
            if (codes.count !== 0 && codes[length] === code.code) length += 1;
            codes.add(code.code);
            prefixes.add(length);
        }
        this.codes = move(codes);
        this.prefixes = move(prefixes);
    }

    // Only the needle is indexed. Both input cursors advance in native coordinates.
    search(from: Position, last: boolean): Hit | null {
        let start = from;
        let at = from;
        let result: Hit | null = null;
        let length: uint32 = 0;
        while (true) {
            const code = at.code;
            if (code === null) return result;
            while (length !== 0 && (length === this.codes.count || this.codes[length] !== code)) {
                const keep = this.prefixes[length - 1];
                while (length > keep) {
                    start = start.next() ?? start;
                    length -= 1;
                }
            }
            at = at.next() ?? at;
            if (this.codes[length] !== code) {
                start = at;
                continue;
            }
            length += 1;
            if (length !== this.codes.count) continue;
            result = new Hit(start, at);
            if (!last) return result;
        }
    }
}

export function find(text: string, part: string, from: Position): Position | null {
    const at = from === text.start ? text.start : from;
    if (part.isEmpty) return at;
    const needle = new Needle(part);
    const found = needle.search(at, false);
    return found === null ? null : found.start;
}

export function findLast(text: string, part: string): Position | null {
    if (part.isEmpty) return text.end;
    const needle = new Needle(part);
    const found = needle.search(text.start, true);
    return found === null ? null : found.start;
}

export function contains(text: string, part: string): boolean {
    return find(text, part, text.start) !== null;
}

export function split(text: string, separator: string): string[] {
    if (separator.isEmpty) throw new Error("The separator is empty");
    const needle = new Needle(separator);
    let pieces: string[] = [];
    let start = text.start;
    while (true) {
        const found = needle.search(start, false);
        if (found === null) break;
        pieces.add(text.slice(start, found.start));
        start = found.end;
    }
    pieces.add(text.slice(start, text.end));
    return move(pieces);
}

export function replaceAll(text: string, part: string, replacement: string): string {
    const pieces = split(text, part);
    return pieces.join(replacement);
}
