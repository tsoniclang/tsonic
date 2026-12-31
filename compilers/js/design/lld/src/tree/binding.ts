import { design } from "../../design.js";
import type { Run } from "./run.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string;
    /** [lld] Null for an authored declaration. For an added binding, the first suffix to try only on collision. */
    readonly firstSuffix: uint32 | null;
    /** [lld] Additional native names in preference order, in Tree.spellings. */
    alternatives: Run<string> | null;

    constructor(wanted: string, firstSuffix: uint32 | null) {
        design();
    }
}

/** [lld] A loop label keeps its tree identity. The printer names only simultaneously active labels distinctly. */
export class Label implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}
