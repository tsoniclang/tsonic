import { Copy } from "lang:capabilities";
import type { Sequence } from "lang:sequences";
import { Position, start, slice } from "./text/positions";
import { readPattern } from "./patterns/reader";
import { readFlags } from "./patterns/flags";
import { Search, test as accepts } from "./patterns/search";
import type { Hit } from "./patterns/hit";

export type Problem = { flags: boolean, offset: uint32, reason: string };
export type Parsed = { value: RegExp, error: null } | { value: null, error: Problem };

type Checked = { source: string, flags: string };

export function literal(pattern: string, flags: string): Parsed {
    return RegExp.compile(pattern, flags);
}

export class RegExp implements Copy {
    private readonly checked: Checked;

    private constructor(checked: Checked) { this.checked = checked; }

    static compile(pattern: string, flags: string): Parsed {
        const syntax = readPattern(pattern);
        if (syntax !== null) {
            return { value: null, error: { flags: false, offset: syntax.start, reason: syntax.reason } };
        }
        const flag = readFlags(flags);
        if (flag !== null) {
            return { value: null, error: { flags: true, offset: flag.start, reason: flag.reason } };
        }
        return { value: new RegExp({ source: pattern, flags: flags }), error: null };
    }

    private static validate(pattern: string, flags: string): Checked {
        const result = RegExp.compile(pattern, flags);
        switch (result) {
            case is<{ value: null, error: Problem }>: throw new Error(result.error.reason);
            default: return result.value.checked;
        }
    }

    constructor(pattern: string) { this.checked = RegExp.validate(pattern, ""); }

    constructor(pattern: string, flags: string) { this.checked = RegExp.validate(pattern, flags); }

    test(text: string): boolean { return accepts(this.checked.source, this.checked.flags, text); }

    find(text: string): Match | null { return this.find(text, start(text)); }

    find(text: string, from: Position): Match | null {
        const search = new Search(this.checked.source, this.checked.flags);
        return Match.read(search, text, from);
    }

    findAll(text: string): Sequence<Match> { return scan(this.checked, text); }
}

// The sequence takes both values. No call can change a suspended cursor.
function* scan(checked: owned<Checked>, text: owned<string>): Sequence<Match> {
    const search = new Search(checked.source, checked.flags);
    let from: Position | null = start(text);
    while (from !== null) {
        const hit = Match.read(search, text, from);
        if (hit === null) return;
        const after = hit.end();
        from = after.compare(hit.start()) === 0 ? after.next() : after;
        yield move(hit);
    }
}

export class Match {
    private readonly hit: Hit;

    private constructor(hit: owned<Hit>) { this.hit = move(hit); }

    static read(search: Search, text: string, from: Position): Match | null {
        const hit = search.find(text, from);
        return hit === null ? null : new Match(move(hit));
    }

    text(): string { return slice(this.hit.text, this.hit.start, this.hit.end); }
    start(): Position { return this.hit.start; }
    end(): Position { return this.hit.end; }

    group(n: uint32): string | null { return this.hit.group(n); }
    group(name: string): string | null { return this.hit.group(name); }

    private boundary(key: string | uint32, first: boolean): Position | null {
        const span = this.hit.range(key);
        if (span === null) return null;
        return first ? span.start : span.end;
    }

    groupStart(n: uint32): Position | null { return this.boundary(n, true); }
    groupStart(name: string): Position | null { return this.boundary(name, true); }
    groupEnd(n: uint32): Position | null { return this.boundary(n, false); }
    groupEnd(name: string): Position | null { return this.boundary(name, false); }
}
