import { Position, start as first, end, slice } from "./positions";
import { join } from "./join";
import { Needle } from "./needle";
import { scan } from "./scan";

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

export function find(this: string, part: string): Position | null {
    return findAt(this, part, first(this));
}

export function find(this: string, part: string, from: Position): Position | null {
    from.compare(first(this));
    return findAt(this, part, from);
}

function findAt(text: string, part: string, from: Position): Position | null {
    if (part === "") {
        return from;
    }
    return scan(text, part, from);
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
