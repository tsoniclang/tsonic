import { next as textNext, code as textCode, Position, start as first, end, slice } from "./positions";
import { join } from "./join";
import { lowerData, lowerIndex, upperData, upperIndex, ignoredData, casedData } from "./data";
import { includes } from "./tables";

// The index holds the starting offset of each variable-width mapping.
function mappedCharacter(code: uint32, fields: Slice<uint32>, entries: Slice<uint32>): string | null {
    let lo: uint32 = 0;
    let hi = entries.len();
    while (lo < hi) {
        const middle = lo + (hi - lo) / 2;
        const row = entries[middle];
        const key = fields[row];
        if (code < key) {
            hi = middle;
        } else if (code > key) {
            lo = middle + 1;
        } else {
            let result = "";
            const stop = row + 2 + fields[row + 1];
            for (let i = row + 2; i < stop; i += 1) {
                result += `${char(fields[i])}`;
            }
            return result;
        }
    }
    return null;
}

export class Letters {
    // The original text determines context, even across multi-scalar changes.
    private follows(text: string, start: Position): boolean {
        let at = start;
        while (true) {
            const next = text.textNext(at);
            if (next === null) {
                return false;
            }
            const code = text.textCode(next);
            if (code === null) {
                return false;
            }
            if (!includes(ignoredData, 0, code)) {
                return includes(casedData, 0, code);
            }
            at = next;
        }
    }

    private change(text: string, upper: boolean): string {
        let parts: string[] = [];
        let start = first(text);
        let at = start;
        let preceded = false;
        while (true) {
            const code = text.textCode(at);
            if (code === null) {
                break;
            }
            let mapped = upper
                ? mappedCharacter(code, upperData, upperIndex)
                : mappedCharacter(code, lowerData, lowerIndex);
            if (!upper && code === 0x3a3 && preceded && !this.follows(text, at)) {
                mapped = "ς";
            }
            if (!includes(ignoredData, 0, code)) {
                preceded = includes(casedData, 0, code);
            }
            const after = text.textNext(at) ?? end(text);
            if (mapped !== null) {
                if (start.compare(at) !== 0) {
                    parts.push(slice(text, start, at));
                }
                parts.push(mapped);
                start = after;
            }
            at = after;
        }
        if (parts.len() === 0) {
            return text;
        }
        parts.push(slice(text, start, end(text)));
        return join(parts, "");
    }

    upper(text: string): string {
        return this.change(text, true);
    }
    lower(text: string): string {
        return this.change(text, false);
    }
}

const letters = new Letters();

export function toUppercase(this: string): string {
    return letters.upper(this);
}
export function toLowercase(this: string): string {
    return letters.lower(this);
}
