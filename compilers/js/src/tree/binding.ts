import type { Run } from "./run.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

// Null firstSuffix marks an authored declaration. A generated binding carries its origin or role.
export class Binding implements ImplicitlyCopyable {
    readonly wanted: string;
    readonly firstSuffix: uint32 | null;
    /** [lld] Additional native names in preference order, in Tree.spellings. */
    alternatives: Run<string> | null;
    module: boolean;
    routine: uint32 | null;

    constructor(wanted: string, firstSuffix: uint32 | null) {
        this.wanted = wanted;
        this.firstSuffix = firstSuffix;
        this.alternatives = null;
        this.module = false;
        this.routine = null;
    }
}

// A jump uses the identity, not the spelling, of its destination.
export class Label implements ImplicitlyCopyable {
    readonly wanted: string | null;
    constructor(wanted: string | null) {
        this.wanted = wanted;
    }
}
