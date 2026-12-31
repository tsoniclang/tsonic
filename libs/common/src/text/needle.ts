import { Copy } from "lang:capabilities";
import { Position } from "./positions";

class Hit implements Copy {
    readonly start: Position;
    readonly end: Position;

    constructor(start: Position, end: Position) {
        this.start = start;
        this.end = end;
    }
}

export class Needle {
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

export function firstMatch(part: string, from: Position): Position | null {
    const needle = new Needle(part);
    const found = needle.search(from, false);
    return found === null ? null : found.start;
}
