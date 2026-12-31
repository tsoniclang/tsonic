import type { Id } from "@base/identity/id";
import { type ImplicitlyCopyable, is, type uint32 } from "@platform/core";

export class LocalName implements ImplicitlyCopyable {
    readonly word: string;
    readonly input: boolean;
    readonly authored: boolean;

    constructor(word: string, input: boolean, authored: boolean) {
        this.authored = authored;
        this.word = word;
        this.input = input;
    }
}

// A storage key and a printable local name have distinct uses.
export class Binding implements ImplicitlyCopyable {
    rebound: boolean;
    spelling: string;
    redirected: boolean;
    suggestion: string;
    firstSuffix: uint32;
    readonly wanted: string | null;
    readonly local: LocalName | null;

    readonly parts: Id<Binding> | null;
    readonly manual: boolean;

    readonly capture: Member | null;

    constructor(parts: Id<Binding> | null, wanted: string | LocalName | null, manual: boolean, capture: Member | null) {
        this.rebound = false;
        this.spelling = "";
        this.redirected = false;
        this.firstSuffix = 1;
        this.suggestion = is<string>(wanted) ? wanted : is<LocalName>(wanted) ? wanted.word : "value";
        this.parts = parts;
        this.capture = capture;
        this.local = is<LocalName>(wanted) ? wanted : null;
        this.wanted = is<string>(wanted) ? wanted : null;
        this.manual = manual;
    }
}

export class Member implements ImplicitlyCopyable {
    readonly receiver: Id<Binding>;
    readonly position: uint32;

    constructor(receiver: Id<Binding>, position: uint32) {
        this.receiver = receiver;
        this.position = position;
    }
}
