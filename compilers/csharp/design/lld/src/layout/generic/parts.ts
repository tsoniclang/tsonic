import { design } from "../../../design.js";
import type { PairIndex } from "@base/identity/pair-index";
import type { uint32, mut } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Types } from "@types/formation/formation";
import type { TypeId } from "@types/rows/type-rows";
import type { GenericSources } from "./sources.js";

/** [lld] One argument of a generic declaration that is itself a union, in the flat struct of the whole union: `Lost | Torn` in `Result<string, Lost | Torn>`. */
export class Part {
    /** [lld] The closed union without null. Its struct implements `IArm<TUnion, E>` for the part. */
    readonly union: TypeId;
    readonly part: TypeId;
    constructor(union: TypeId, part: TypeId) {
        design();
    }
}

/** [lld] The struct of each row answers `Has`, `Of` and `Take` for the part by the tags of its alternatives. A read makes a view of the part in a new cell, which owns nothing. */
export class Parts {
    rows: Part[];
    /** [lld] The unions that are such an argument. Their structs implement `IAlternatives`, so a loan of a wider union can be asked for them. */
    unions: Set<uint32>;
    private known: PairIndex;
    constructor() {
        design();
    }
    /** [lld] Add each pair once. One part both with null and without it is an internal error, since C# has one struct for both. */
    add(this: mut<Parts>, types: Types, union: TypeId, part: TypeId): void {
        design();
    }
}

/** [lld] Read the Shape needs of every selected application, and the supplier of each need for the flat union. A need that C# answers by itself has no struct argument, so it adds a union and no row. Nothing here looks at a body. */
export function partsOf(sources: GenericSources, selected: Selection): Parts {
    design();
}
