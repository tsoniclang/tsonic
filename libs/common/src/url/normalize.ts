import { Map } from "../collections";
import { fromCode, join } from "../text";
import { words } from "../text/tables";
import { combining, composition, decomposition, mappings, sequences } from "./data";

// Inclusive rows sorted by first scalar.
export function lookup(rows: Slice<uint32>, c: uint32, other: uint32): uint32 {
    let first: uint32 = 0;
    let end = rows.len() / 3;
    while (first < end) {
        const mid = first + (end - first) / 2;
        const at = mid * 3;
        if (c < rows[at]) {
            end = mid;
        } else if (c > rows[at + 1]) {
            first = mid + 1;
        } else {
            return rows[at + 2];
        }
    }
    return other;
}

function pair(a: uint32, b: uint32): uint64 {
    return (uint64(a) << 21) | uint64(b);
}

function pairs(): Map<uint64, uint32> {
    const data = words(composition);
    let table = new Map<uint64, uint32>();
    for (let i: uint32 = 0; i < data.len(); i += 3) {
        table.set(pair(data[i], data[i + 1]), data[i + 2]);
    }
    return move(table);
}

export class Normalization {
    private readonly rules: uint32[];
    private readonly values: uint32[];
    private readonly forms: uint32[];
    private readonly classes: uint32[];
    private readonly composites: Map<uint64, uint32>;

    constructor() {
        this.rules = words(mappings);
        this.values = words(sequences);
        this.forms = words(decomposition);
        this.classes = words(combining);
        this.composites = pairs();
    }

    order(c: uint32): uint32 {
        return lookup(this.classes, c, 0);
    }

    valid(c: uint32): boolean {
        return lookup(this.rules, c, 0xffffffff) === 0xffffffff;
    }

    private ordered(out: mut<uint32[]>, c: uint32): void {
        const weight = this.order(c);
        let i = out.len();
        if (weight !== 0) {
            while (i !== 0 && this.order(out[i - 1]) > weight) {
                i -= 1;
            }
        }
        out.insert(i, c);
    }

    private expand(out: mut<uint32[]>, c: uint32): void {
        if (c >= 0xac00 && c < 0xd7a4) {
            const syllable = c - 0xac00;
            out.push(0x1100 + syllable / 588);
            out.push(0x1161 + (syllable % 588) / 28);
            if (syllable % 28 !== 0) {
                out.push(0x11a7 + (syllable % 28));
            }
            return;
        }
        const at = lookup(this.forms, c, 0);
        if (at === 0) {
            this.ordered(out, c);
        } else {
            for (let i: uint32 = 1; i <= this.values[at]; i += 1) {
                this.ordered(out, this.values[at + i]);
            }
        }
    }

    private combine(a: uint32, b: uint32): uint32 | null {
        if (a >= 0x1100 && a <= 0x1112 && b >= 0x1161 && b <= 0x1175) {
            return 0xac00 + (a - 0x1100) * 588 + (b - 0x1161) * 28;
        }
        if (a >= 0xac00 && a < 0xd7a4 && (a - 0xac00) % 28 === 0 && b >= 0x11a8 && b <= 0x11c2) {
            return a + (b - 0x11a7);
        }
        return this.composites.get(pair(a, b));
    }

    private compose(input: Slice<uint32>): string {
        let out: uint32[] = [];
        let starter: uint32 | null = null;
        let previous: uint32 = 0;
        for (const c of input) {
            const weight = this.order(c);
            if (starter !== null && (previous === 0 || previous < weight)) {
                const joined = this.combine(out[starter], c);
                if (joined !== null) {
                    out[starter] = joined;
                    continue;
                }
            }
            if (weight === 0) {
                starter = out.len();
            }
            previous = weight;
            out.push(c);
        }
        let parts: string[] = [];
        for (const value of out) {
            parts.push(fromCode(value) ?? "");
        }
        return parts.join("");
    }

    domain(text: string): string | null {
        let expanded: uint32[] = [];
        for (const c of text) {
            const offset = lookup(this.rules, c.code, 0xffffffff);
            if (offset === 1) {
                return null;
            }
            if (offset === 0xffffffff) {
                this.expand(expanded, c.code);
            } else {
                for (let i: uint32 = 1; i <= this.values[offset]; i += 1) {
                    this.expand(expanded, this.values[offset + i]);
                }
            }
        }
        return this.compose(expanded);
    }
}
