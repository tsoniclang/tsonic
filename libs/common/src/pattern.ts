import { Clone } from "lang:capabilities";
import { operators } from "lang:arithmetic";
import { next, Position, start, slice } from "./text/positions";
import { readPattern, spelling } from "./patterns/reader";
import { PatternMistake, readFlags } from "./patterns/flags";
import { Pattern } from "./patterns/program";
import { translate } from "./patterns/translate";
import { type Prepared, shared, find, test as accepts } from "./patterns/search";
import type { Hit } from "./patterns/hit";

export type Problem = { flags: boolean; offset: uint32; reason: string };
export type Parsed = { value: RegExp; error: null } | { value: null; error: Problem };

export function literal(pattern: string, flags: string): Parsed {
    return RegExp.compile(pattern, flags);
}

function prepare(pattern: string, flags: string): Pattern | Problem {
    const codes = spelling(pattern);
    const syntax = readPattern(codes);
    if (syntax !== null) {
        return { flags: false, offset: syntax.start, reason: syntax.reason };
    }
    const flag = readFlags(flags);
    if (is<PatternMistake>(flag)) {
        return { flags: true, offset: flag.start, reason: flag.reason };
    }
    return translate(pattern, flags, codes, flag);
}

function dynamic(pattern: string, flags: string): Prepared {
    const program = prepare(pattern, flags);
    if (is<Pattern>(program)) {
        return shared(move(program));
    }
    throw new Error(program.reason);
}

export class RegExp implements Clone {
    private readonly program: Prepared;

    private constructor(program: owned<Prepared>) {
        this.program = move(program);
    }

    static compile(pattern: string, flags: string): Parsed {
        const program = prepare(pattern, flags);
        if (is<Pattern>(program)) {
            return { value: new RegExp(move(program)), error: null };
        }
        return { value: null, error: program };
    }

    constructor(pattern: string) {
        this.program = dynamic(pattern, "");
    }

    constructor(pattern: string, flags: string) {
        this.program = dynamic(pattern, flags);
    }

    [operators.clone](this: RegExp): RegExp {
        if (is<Pattern>(this.program)) {
            return new RegExp(shared(this.program.duplicate()));
        }
        return new RegExp(this.program.clone());
    }

    test(text: string): boolean {
        return accepts(this.program, text);
    }

    find(text: string): Match | null {
        return this.find(text, start(text));
    }

    find(text: string, from: Position): Match | null {
        return Match.read(this.program, text, from);
    }

    findAll(this: RegExp, text: string): origins<Matches, this> {
        return new Matches(this, text);
    }
}

export class Matches {
    private readonly pattern: borrow<RegExp, pattern>;
    private readonly text: string;

    constructor(pattern: RegExp, text: string) {
        this.pattern = pattern;
        this.text = text;
    }

    [operators.iterate](this: Matches): origins<MatchCursor, this> {
        return new MatchCursor(this.pattern, this.text);
    }
}

export class MatchCursor {
    private readonly pattern: borrow<RegExp, pattern>;
    private readonly text: string;
    private from: Position | null;

    constructor(pattern: RegExp, text: string) {
        this.pattern = pattern;
        this.text = text;
        this.from = start(text);
    }

    [operators.next](this: mut<MatchCursor>): Match | null {
        const from = this.from;
        if (from === null) {
            return null;
        }
        const hit = this.pattern.find(this.text, from);
        if (hit === null) {
            this.from = null;
            return null;
        }
        const after = hit.end();
        this.from = after.compare(hit.start()) === 0 ? this.text.next(after) : after;
        return move(hit);
    }
}

export class Match {
    private readonly hit: Hit;

    private constructor(hit: owned<Hit>) {
        this.hit = move(hit);
    }

    static read(program: Prepared, text: string, from: Position): Match | null {
        const hit = find(program, text, from);
        return hit === null ? null : new Match(move(hit));
    }

    text(): string {
        return slice(this.hit.text, this.hit.start, this.hit.end);
    }
    start(): Position {
        return this.hit.start;
    }
    end(): Position {
        return this.hit.end;
    }

    group(n: uint32): string | null {
        return this.hit.group(n);
    }
    group(name: string): string | null {
        return this.hit.group(name);
    }

    private boundary(key: string | uint32, first: boolean): Position | null {
        const span = this.hit.range(key);
        if (span === null) {
            return null;
        }
        return first ? span.start : span.end;
    }

    groupStart(n: uint32): Position | null {
        return this.boundary(n, true);
    }
    groupStart(name: string): Position | null {
        return this.boundary(name, true);
    }
    groupEnd(n: uint32): Position | null {
        return this.boundary(n, false);
    }
    groupEnd(name: string): Position | null {
        return this.boundary(name, false);
    }
}
