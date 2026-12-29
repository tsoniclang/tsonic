import { Position, start as first, end, slice } from "./positions";
import { join } from "./join";
import { lowerData, upperData, ignoredData, casedData } from "./data";
import { includes, words } from "./tables";

// The generated rows are ordered by scalar. Index their variable-width records once.
class Mapping {
    private readonly fields: uint32[];
    private readonly entries: uint32[];

    constructor(rows: string) {
        const data = words(rows);
        let offsets: uint32[] = [];
        let i: uint32 = 0;
        while (i < data.len()) {
            offsets.push(i);
            i += 2 + data[i + 1];
        }
        this.fields = move(data);
        this.entries = move(offsets);
    }

    get(code: uint32): string | null {
        let lo: uint32 = 0;
        let hi = this.entries.len();
        while (lo < hi) {
            const middle = lo + (hi - lo) / 2;
            const row = this.entries[middle];
            const key = this.fields[row];
            if (code < key) {
                hi = middle;
            } else if (code > key) {
                lo = middle + 1;
            } else {
                let result = "";
                const stop = row + 2 + this.fields[row + 1];
                for (let i = row + 2; i < stop; i += 1) {
                    result += `${char(this.fields[i])}`;
                }
                return result;
            }
        }
        return null;
    }
}

export class Letters {
    private readonly capitals: Mapping;
    private readonly small: Mapping;
    private readonly ignored: uint32[];
    private readonly cased: uint32[];

    constructor() {
        this.capitals = new Mapping(upperData);
        this.small = new Mapping(lowerData);
        this.ignored = words(ignoredData);
        this.cased = words(casedData);
    }

    // The original text determines context, even across multi-scalar changes.
    private follows(start: Position): boolean {
        let at = start;
        while (true) {
            const next = at.next();
            if (next === null) {
                return false;
            }
            const code = next.code();
            if (code === null) {
                return false;
            }
            if (!includes(this.ignored, 0, code)) {
                return includes(this.cased, 0, code);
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
            const code = at.code();
            if (code === null) {
                break;
            }
            let mapped = upper ? this.capitals.get(code) : this.small.get(code);
            if (!upper && code === 0x3a3 && preceded && !this.follows(at)) {
                mapped = "ς";
            }
            if (!includes(this.ignored, 0, code)) {
                preceded = includes(this.cased, 0, code);
            }
            const after = at.next() ?? end(text);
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
