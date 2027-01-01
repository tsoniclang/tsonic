import { type TemporaryRole } from "./choices.js";
import type { Id } from "@base/identity/id";
import { type owned, type ImplicitlyCopyable, is, type uint32 } from "@platform/core";

export class LocalName implements ImplicitlyCopyable {
    readonly word: string;
    readonly input: boolean;
    readonly authored: boolean;

    constructor(word: owned<string>, input: boolean, authored: boolean) {
        this.authored = authored;
        this.word = word;
        this.input = input;
    }
}

// A storage key and a printable local name have distinct uses.
export class Temporary implements ImplicitlyCopyable {
    readonly role: TemporaryRole;
    readonly word: string | null;
    constructor(role: TemporaryRole, word: owned<string | null>) {
        this.role = role;
        this.word = word;
    }
}

export class Binding implements ImplicitlyCopyable {
    rebound: boolean;
    spelling: string;
    redirected: boolean;
    readonly wanted: string | null;
    readonly role: TemporaryRole | null;
    readonly local: LocalName | null;

    readonly parts: Id<Binding> | null;
    readonly manual: boolean;

    readonly capture: Member | null;

    constructor(
        parts: Id<Binding> | null,
        wanted: Temporary | LocalName | null,
        manual: boolean,
        capture: Member | null,
    ) {
        this.rebound = false;
        this.spelling = "";
        this.redirected = false;
        this.parts = parts;
        this.capture = capture;
        this.local = is<LocalName>(wanted) ? wanted : null;
        this.role = is<Temporary>(wanted) ? wanted.role : null;
        this.wanted = is<Temporary>(wanted) ? wanted.word : null;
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
