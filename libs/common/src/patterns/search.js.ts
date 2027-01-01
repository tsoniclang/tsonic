import { Engine, search, test as matches } from "platform:pattern";
import { Arc } from "../arc";
import { Position, checkedUnit, start } from "../text/positions";
import { Pattern } from "./program";
import { Span, type Capture } from "./work";
import { Hit } from "./hit";

class Dynamic {
    private readonly pattern: Pattern;
    private readonly engine: Engine;

    constructor(pattern: owned<Pattern>) {
        this.engine = new Engine(pattern.description.source, pattern.description.flags);
        this.pattern = move(pattern);
    }

    find(text: string, from: Position): Hit | null {
        return result(this.pattern, text, from, this.engine.search(text, from.unit()));
    }

    test(text: string): boolean {
        return this.engine.test(text);
    }
}

export type Prepared = Pattern | Arc<Dynamic>;

export function shared(pattern: owned<Pattern>): Prepared {
    return new Arc<Dynamic>(new Dynamic(move(pattern)));
}

function boundary(text: string, unit: int64): Position {
    if (unit < 0 || unit > 4294967295) {
        throw new Error("Invalid pattern offset");
    }
    const p = Position.fromUnit(text, uint32(unit));
    if (p === null) {
        throw new Error("Invalid pattern boundary");
    }
    return p;
}

function snapshot(text: string, pairs: Slice<int64>): Capture[] {
    if (pairs.len() < 2 || pairs.len() % 2 !== 0) {
        throw new Error("Missing pattern offsets");
    }
    let ranges: Capture[] = [];
    for (let i: uint32 = 0; i < pairs.len(); i += 2) {
        const a = pairs[i];
        const b = pairs[i + 1];
        if (i !== 0 && a === -1 && b === -1) {
            ranges.push({ span: null, name: null });
        } else {
            if (b < a) {
                throw new Error("Invalid pattern range");
            }
            ranges.push({ span: new Span(boundary(text, a), boundary(text, b)), name: null });
        }
    }
    return move(ranges);
}

function result(pattern: Pattern, text: string, from: Position, pairs: owned<int64[] | null>): Hit | null {
    if (pairs === null) {
        return null;
    }
    if (pairs.len() !== 2 * (pattern.captures + 1)) {
        throw new Error("Invalid group count");
    }
    const ranges = snapshot(text, pairs);
    const whole = ranges[0].span;
    if (whole === null || whole.start.compare(from) < 0) {
        throw new Error("Invalid pattern start");
    }
    return new Hit(pattern.names, text, move(ranges));
}

export function find(source: Prepared, text: string, from: Position): Hit | null {
    checkedUnit(text, from);
    if (is<Pattern>(source)) {
        const key = source.description;
        return result(source, text, from, search(key.source, key.flags, text, from.unit()));
    }
    return source.value.find(text, from);
}

export function test(source: Prepared, text: string): boolean {
    if (is<Pattern>(source)) {
        return matches(source.description.source, source.description.flags, text);
    }
    return source.value.test(text);
}
