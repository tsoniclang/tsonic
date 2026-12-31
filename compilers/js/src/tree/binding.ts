import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// Null firstSuffix marks an authored declaration. A generated binding carries its origin or role.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string;
    readonly firstSuffix: uint32 | null;

    constructor(wanted: string, firstSuffix: uint32 | null) {
        this.wanted = wanted;
        this.firstSuffix = firstSuffix;
    }
}

// The target of a break or continue. Its identity is all that matters.
export class Label implements ImplicitlyCopyable {
    constructor() {}
}
