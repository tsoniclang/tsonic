import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class PatternFlags implements ImplicitlyCopyable {
    readonly ignoresCase: boolean;
    readonly everyLine: boolean;
    readonly dotAll: boolean;

    constructor(ignoresCase: boolean, everyLine: boolean, dotAll: boolean) {
        this.ignoresCase = ignoresCase;
        this.everyLine = everyLine;
        this.dotAll = dotAll;
    }

    same(other: PatternFlags): boolean {
        return this.ignoresCase === other.ignoresCase && this.everyLine === other.everyLine && this.dotAll === other.dotAll;
    }
}

// A pattern as it is written between the two slashes.
export class PatternText implements ImplicitlyCopyable {
    readonly text: string;
    readonly flags: PatternFlags;

    constructor(text: string, flags: PatternFlags) {
        this.text = text;
        this.flags = flags;
    }

    same(other: PatternText): boolean { return this.text === other.text && this.flags.same(other.flags); }
}

// Where a pattern or its flags are wrong, in units of the text.
export class PatternMistake implements ImplicitlyCopyable {
    readonly start: uint32;
    readonly end: uint32;
    readonly reason: string;

    constructor(start: uint32, end: uint32, reason: string) {
        this.start = start;
        this.end = end;
        this.reason = reason;
    }
}
