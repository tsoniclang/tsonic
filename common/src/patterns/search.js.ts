import { search, test as matches } from "platform:pattern";
import { Map } from "../collections";
import { Position, start } from "../text/positions";
import { contains } from "../text/search";
import { translate } from "./translate";
import { Span } from "./work";
import { Hit } from "./hit";

function boundary(text: string, unit: int64): Position {
    if (unit < 0 || unit > 4294967295) throw new Error("Invalid pattern offset");
    const p = Position.fromUnit(text, uint32(unit));
    if (p === null) throw new Error("Invalid pattern boundary");
    return p;
}

function snapshot(text: string, pairs: Slice<int64>): (Span | null)[] {
    if (pairs.len() < 2 || pairs.len() % 2 !== 0) throw new Error("Missing pattern offsets");
    let ranges: (Span | null)[] = [];
    for (let i: uint32 = 0; i < pairs.len(); i += 2) {
        const a = pairs[i];
        const b = pairs[i + 1];
        if (i !== 0 && a === -1 && b === -1) ranges.push(null);
        else {
            if (b < a) throw new Error("Invalid pattern range");
            ranges.push(new Span(boundary(text, a), boundary(text, b)));
        }
    }
    return move(ranges);
}

export class Search {
    private readonly source: string;
    private readonly flags: string;
    private readonly names: Map<string, uint32>;

    constructor(source: string, flags: string) {
        this.source = source;
        this.flags = flags;
        let names = new Map<string, uint32>();
        if (source.contains("(?<")) {
            const parsed = translate(source, flags);
            for (const entry of parsed.names) names.set(entry.key, entry.value);
        }
        this.names = move(names);
    }

    find(text: string, from: Position): Hit | null {
        from.compare(start(text));
        const pairs = search(this.source, this.flags, text, from.unit());
        if (pairs === null) return null;
        const ranges = snapshot(text, pairs);
        const whole = ranges[0];
        if (whole === null || whole.start.compare(from) < 0) throw new Error("Invalid pattern start");
        return new Hit(this.names, text, whole.start, whole.end, move(ranges));
    }
}

export function test(source: string, flags: string, text: string): boolean {
    return matches(source, flags, text);
}
