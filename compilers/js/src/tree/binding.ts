import type { ImplicitlyCopyable } from "@platform/core";

// The printer chooses the name. A temporary wants none.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string | null;

    constructor(wanted: string | null) {
        this.wanted = wanted;
    }
}

// The target of a break or continue. Its identity is all that matters.
export class Label implements ImplicitlyCopyable {
    constructor() {}
}
