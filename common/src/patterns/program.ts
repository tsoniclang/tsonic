import { required } from "./properties";
import { Map } from "../collections";
import { find } from "../text/search";

// Translation owns no search position. Every link is an alternative index.
export class Range {
    readonly low: uint32;
    readonly high: uint32;

    constructor(low: uint32, high: uint32) {
        this.low = low;
        this.high = high;
    }
}

export class Predicate {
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

export class CharacterClass {
    readonly negative: boolean;
    readonly members: Member[];

    constructor(negative: boolean, members: owned<Member[]>) {
        this.negative = negative;
        this.members = move(members);
    }
}

export class Boundary {
    readonly kind: uint32; // ^, $, b or B

    constructor(kind: uint32) {
        this.kind = kind;
    }
}

export class Dot {}

export class Reference {
    readonly key: string | uint32;

    constructor(key: string | uint32) {
        this.key = key;
    }
}

export class Group {
    readonly first: uint32;
    readonly capture: uint32;

    constructor(first: uint32, capture: uint32) {
        this.first = first;
        this.capture = capture;
    }
}

export class Assertion {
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

export class Repeat {
    readonly low: string;
    readonly high: string | null;
    readonly lazy: boolean;

    constructor(low: string, high: string | null, lazy: boolean) {
        this.low = low;
        this.high = high;
        this.lazy = lazy;
    }
}

export class Term {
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

export class Pattern {
    readonly ignoreCase: boolean;
    readonly multiline: boolean;
    readonly dotAll: boolean;
    captures: uint32;
    names: Map<string, uint32>;
    choices: Alternative[];

    constructor(flags: string) {
        this.ignoreCase = flags.find("i") !== null;
        this.multiline = flags.find("m") !== null;
        this.dotAll = flags.find("s") !== null;
        this.captures = 0;
        this.names = new Map<string, uint32>();
        this.choices = [];
    }

    // The name table is complete before this lookup, including forward references.
    group(key: string | uint32): uint32 {
        return groupIndex(this.names, this.captures, key);
    }
}

export function groupIndex(names: Map<string, uint32>, count: uint32, key: string | uint32): uint32 {
    switch (key) {
        case is<uint32>:
            if (key <= count) return key;
        case is<string>:
            const index = names.get(key);
            if (index !== null) return index;
    }
    throw new Error("The pattern has no such group");
}
