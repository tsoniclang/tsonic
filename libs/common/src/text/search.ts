import { Copy } from "lang:capabilities";
import { Position, start as first, end, slice } from "./positions";
import { join } from "./join";
import { findUnit } from "./scan";
import { unitLength } from "./units";

export function startsWith(this: string, part: string): boolean {
    return first(this).after(part) !== null;
}

export function endsWith(this: string, part: string): boolean {
    let a = end(this);
    let b = end(part);
    while (true) {
        const left = a.previous();
        const right = b.previous();
        if (right === null) {
            return true;
        }
        if (left === null || (left.code() ?? 0) !== (right.code() ?? 0)) {
            return false;
        }
        a = left;
        b = right;
    }
}

class Hit implements Copy {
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
            while (length !== 0 && codes[length] !== code.code) {
                length = prefixes[length - 1];
            }
            if (codes.len() !== 0 && codes[length] === code.code) {
                length += 1;
            }
            codes.push(code.code);
            prefixes.push(length);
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
            const code = at.code();
            if (code === null) {
                return result;
            }
            while (length !== 0 && (length === this.codes.len() || this.codes[length] !== code)) {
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
            if (length !== this.codes.len()) {
                continue;
            }
            result = new Hit(start, at);
            if (!last) {
                return result;
            }
        }
    }
}

export function find(this: string, part: string): Position | null {
    return find(this, part, first(this));
}

export function find(this: string, part: string, from: Position): Position | null {
    from.compare(first(this));
    if (part === "") {
        return from;
    }
    if (unitLength(part) === 1) {
        const offset = findUnit(this, part, from.unit());
        return offset === null ? null : Position.fromUnit(this, offset);
    }
    const needle = new Needle(part);
    const found = needle.search(from, false);
    return found === null ? null : found.start;
}

export function findLast(this: string, part: string): Position | null {
    if (part === "") {
        return end(this);
    }
    const needle = new Needle(part);
    const found = needle.search(first(this), true);
    return found === null ? null : found.start;
}

export function contains(this: string, part: string): boolean {
    return find(this, part, first(this)) !== null;
}

export function splitText(text: string, separator: string): string[] {
    if (separator === "") {
        throw new Error("The separator is empty");
    }
    const needle = new Needle(separator);
    let pieces: string[] = [];
    let start = first(text);
    while (true) {
        const found = needle.search(start, false);
        if (found === null) {
            break;
        }
        pieces.push(slice(text, start, found.start));
        start = found.end;
    }
    pieces.push(slice(text, start, end(text)));
    return move(pieces);
}

export function replaceText(text: string, part: string, replacement: string): string {
    const pieces = splitText(text, part);
    return join(pieces, replacement);
}
