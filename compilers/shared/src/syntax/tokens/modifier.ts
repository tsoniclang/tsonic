import type { ImplicitlyCopyable } from "../../platform/core.js";
import type { Span } from "../../source/span.js";

// The places of `async` and of `*`. At least one of them is there.
export class FunctionModifier implements ImplicitlyCopyable {
    readonly word: Span | null;
    readonly star: Span | null;

    constructor(word: Span | null, star: Span | null) {
        this.word = word;
        this.star = star;
    }

    // Whether the body can wait for a task.
    waits(): boolean {
        return this.word !== null;
    }
    // Whether the body gives a sequence.
    yields(): boolean {
        return this.star !== null;
    }
}
