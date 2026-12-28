import type { Id } from "@base/identity/id";
import { type ImplicitlyCopyable, is, type uint32 } from "@platform/core";

export class SourceName implements ImplicitlyCopyable {
    readonly word: string;
    readonly input: boolean;

    constructor(word: string, input: boolean) {
        this.word = word;
        this.input = input;
    }
}

// A generated role and a word of the source have distinct uses.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;
    readonly source: SourceName | null;

    readonly guarded: uint32;
    readonly manual: boolean;

    readonly capture: Member | null;

    constructor(guarded: uint32, wanted: string | SourceName | null, manual: boolean, capture: Member | null) {
        this.guarded = guarded;
        this.capture = capture;
        this.source = is<SourceName>(wanted) ? wanted : null;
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
