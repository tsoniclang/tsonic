import type { RegExp, Match } from "./pattern";
import { start, end, slice } from "./text/positions";
import { splitText, replaceText } from "./text/search";
import { join } from "./text/join";

export { join, start, end, slice };
export { Position, code, next, previous, after, at8, at16, offset8, offset16 } from "./text/positions";
export { isEmpty, byteCount, characterCount, compare, trim, fromCode } from "./text/scalars";
export { toBytes, fromBytes } from "./text/utf8";
export { contains, startsWith, endsWith, find, findLast } from "./text/search";
export { toUppercase, toLowercase } from "./text/letters";
export {
    parseInt8,
    parseInt16,
    parseInt32,
    parseInt64,
    parseInt128,
    parseUint8,
    parseUint16,
    parseUint32,
    parseUint64,
    parseUint128,
} from "./numbers/integer";
export { parseFloat16, parseBfloat16, parseFloat32, parseFloat64 } from "./numbers/parse";

export function split(this: string, separator: string): string[] {
    return splitText(this, separator);
}

export function split(this: string, pattern: RegExp): string[] {
    let pieces: string[] = [];
    let first = start(this);
    const last = end(this);
    if (this === "" && pattern.test(this)) {
        return move(pieces);
    }
    for (const hit of pattern.findAll(this)) {
        if (hit.start().compare(last) === 0) {
            break;
        }
        if (hit.end().compare(first) === 0) {
            continue;
        }
        pieces.push(slice(this, first, hit.start()));
        first = hit.end();
    }
    pieces.push(slice(this, first, last));
    return move(pieces);
}

type Replacement = string | ((m: Match) => string);

function rewrite(text: string, pattern: RegExp, by: Replacement, all: boolean): string {
    let parts: string[] = [];
    let first = start(text);
    for (const hit of pattern.findAll(text)) {
        parts.push(slice(text, first, hit.start()));
        switch (by) {
            case is<string>:
                parts.push(by);
            default:
                parts.push(by(hit));
        }
        first = hit.end();
        if (!all) {
            break;
        }
    }
    parts.push(slice(text, first));
    return join(parts, "");
}

export function replace(this: string, pattern: RegExp, by: string): string {
    return rewrite(this, pattern, by, false);
}

export function replace(this: string, pattern: RegExp, by: (m: Match) => string): string {
    return rewrite(this, pattern, by, false);
}

export function replaceAll(this: string, part: string, by: string): string {
    return replaceText(this, part, by);
}

export function replaceAll(this: string, pattern: RegExp, by: string): string {
    return rewrite(this, pattern, by, true);
}

export function replaceAll(this: string, pattern: RegExp, by: (m: Match) => string): string {
    return rewrite(this, pattern, by, true);
}
