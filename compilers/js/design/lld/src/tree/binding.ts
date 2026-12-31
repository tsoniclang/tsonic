import { design } from "../../design.js";
import type { Run } from "./run.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class Binding implements ImplicitlyCopyable {
    readonly wanted: string;
    /** [lld] Null for an authored declaration. For an added binding, the first suffix to try only on collision. */
    readonly firstSuffix: uint32 | null;
    /** [lld] Additional native names in preference order, in Tree.spellings. */
    alternatives: Run<string> | null;
    /** [lld] A module declaration or import. */
    module: boolean;
    /** [lld] Enclosing source routine for a local. Nested closures share the outer routine. */
    routine: uint32 | null;

    constructor(wanted: string, firstSuffix: uint32 | null) {
        design();
    }
}

/** [lld] A label keeps its identity and authored spelling. A generated step or loop label has no spelling. */
export class Label implements ImplicitlyCopyable {
    readonly wanted: string | null;
    constructor(wanted: string | null) {
        design();
    }
}
