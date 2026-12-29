import { required } from "./properties";
import { Copy } from "lang:capabilities";
import { find } from "../text/search";

// Translation owns no search position. Every link is an alternative index.
export class Range implements Copy {
    readonly low: uint32;
    readonly high: uint32;

    constructor(low: uint32, high: uint32) {
        this.low = low;
        this.high = high;
    }
}

export class Predicate implements Copy {
    // d, s, w or the spelling between the braces of a Unicode property.
    readonly name: string;
    readonly offset: uint32;
    readonly negative: boolean;

    constructor(name: string, negative: boolean) {
        this.name = name;
        this.offset = name === "s" || name === "w" || name === "d" ? 0 : required(name);
        this.negative = negative;
    }
}

export type Member = Range | Predicate;

export class CharacterClass implements Copy {
    readonly negative: boolean;
    readonly first: uint32;
    readonly limit: uint32;

    constructor(negative: boolean, first: uint32, limit: uint32) {
        this.negative = negative;
        this.first = first;
        this.limit = limit;
    }
}

export class Boundary implements Copy {
    readonly kind: uint32; // ^, $, b or B

    constructor(kind: uint32) {
        this.kind = kind;
    }
}

export class Dot implements Copy {}

export class Reference implements Copy {
    readonly key: string | uint32;

    constructor(key: string | uint32) {
        this.key = key;
    }
}

export class Group implements Copy {
    readonly first: uint32;
    readonly capture: uint32;

    constructor(first: uint32, capture: uint32) {
        this.first = first;
        this.capture = capture;
    }
}

export class Assertion implements Copy {
    readonly first: uint32;
    readonly behind: boolean;
    readonly negative: boolean;

    constructor(first: uint32, behind: boolean, negative: boolean) {
        this.first = first;
        this.behind = behind;
        this.negative = negative;
    }
}

export type Atom = Range | Predicate | CharacterClass | Boundary | Dot | Reference | Group | Assertion;

export class Repeat implements Copy {
    readonly low: string;
    readonly high: string | null;
    readonly lazy: boolean;

    constructor(low: string, high: string | null, lazy: boolean) {
        this.low = low;
        this.high = high;
        this.lazy = lazy;
    }
}

export class Term implements Copy {
    readonly atom: Atom;
    readonly repeat: Repeat | null;
    readonly first: uint32;
    readonly limit: uint32;

    constructor(atom: owned<Atom>, repeat: owned<Repeat | null>, first: uint32, limit: uint32) {
        this.atom = move(atom);
        this.repeat = move(repeat);
        this.first = first;
        this.limit = limit;
    }
}

export class Alternative {
    terms: Term[];
    next: uint32 | null;

    constructor() {
        this.terms = [];
        this.next = null;
    }
}

export type Name = { key: string; index: uint32 };
export type Description = { source: string; flags: string };

export class Pattern {
    readonly description: Description;
    readonly ignoreCase: boolean;
    readonly multiline: boolean;
    readonly dotAll: boolean;
    captures: uint32;
    names: Name[];
    choices: Alternative[];
    members: Member[];

    constructor(source: string, flags: string) {
        this.description = { source: source, flags: flags };
        this.ignoreCase = flags.find("i") !== null;
        this.multiline = flags.find("m") !== null;
        this.dotAll = flags.find("s") !== null;
        this.captures = 0;
        this.names = [];
        this.choices = [];
        this.members = [];
    }

    // Only an explicit new owner of literal data needs separate lists.
    duplicate(): Pattern {
        let other = new Pattern(this.description.source, this.description.flags);
        other.names = [...this.names];
        other.members = [...this.members];
        other.captures = this.captures;
        other.choices.reserve(this.choices.len());
        for (const choice of this.choices) {
            let copy = new Alternative();
            copy.terms = [...choice.terms];
            copy.next = choice.next;
            other.choices.push(move(copy));
        }
        return move(other);
    }

    // The name table is complete before this lookup, including forward references.
    group(key: string | uint32): uint32 {
        return groupIndex(this.names, this.captures, key);
    }
}

export function groupIndex(names: Slice<Name>, count: uint32, key: string | uint32): uint32 {
    switch (key) {
        case is<uint32>:
            if (key <= count) {
                return key;
            }
        case is<string>:
            for (const entry of names) {
                if (entry.key === key) {
                    return entry.index;
                }
            }
    }
    throw new Error("The pattern has no such group");
}
