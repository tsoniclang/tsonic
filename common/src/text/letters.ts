import { Position } from "lang:text";
import { lowerData, upperData, ignoredData, casedData } from "./data";
import { includes, words } from "./tables";

function mapping(rows: string): Map<uint32, string> {
    const data = words(rows);
    let result = new Map<uint32, string>();
    let i: uint32 = 0;
    while (i < data.count) {
        const source = data[i];
        const stop = i + 2 + data[i + 1];
        let value = "";
        i += 2;
        while (i < stop) {
            value += string.fromCode(data[i]) ?? "";
            i += 1;
        }
        result.set(source, value);
    }
    return move(result);
}

export class Letters {
    private readonly capitals: Map<uint32, string>;
    private readonly small: Map<uint32, string>;
    private readonly ignored: uint32[];
    private readonly cased: uint32[];

    constructor() {
        this.capitals = mapping(upperData);
        this.small = mapping(lowerData);
        this.ignored = words(ignoredData);
        this.cased = words(casedData);
    }

    // The original text determines context, even across multi-scalar changes.
    private follows(start: Position): boolean {
        let at = start;
        while (true) {
            const next = at.next();
            if (next === null) return false;
            const code = next.code;
            if (code === null) return false;
            if (!includes(this.ignored, 0, code)) return includes(this.cased, 0, code);
            at = next;
        }
    }

    private change(text: string, upper: boolean): string {
        let parts: string[] = [];
        let start = text.start;
        let at = start;
        let preceded = false;
        while (true) {
            const code = at.code;
            if (code === null) break;
            let mapped = upper ? this.capitals.get(code) : this.small.get(code);
            if (!upper && code === 0x3a3 && preceded && !this.follows(at)) mapped = "ς";
            if (!includes(this.ignored, 0, code)) preceded = includes(this.cased, 0, code);
            const after = at.next() ?? text.end;
            if (mapped !== null) {
                if (start !== at) parts.add(text.slice(start, at));
                parts.add(mapped);
                start = after;
            }
            at = after;
        }
        if (parts.count === 0) return text;
        parts.add(text.slice(start, text.end));
        return parts.join("");
    }

    upper(text: string): string { return this.change(text, true); }
    lower(text: string): string { return this.change(text, false); }
}
