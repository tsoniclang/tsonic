import { design } from "../../../design.js";
import type { Homes } from "./bindings.js";
import type { Routine } from "../../tree/routine.js";
import type { Context } from "@program/targets/control/events";
import type { Refusal, SourceSite } from "@program/rows/program";
import type { Expression } from "../../tree/expression.js";

/** [lld] One native routine, its current lexical block and the exact selected cleanup context. */
export class Frame {
    readonly homes: Homes;
    routine: Routine;
    context: Context;
    issue: Refusal | null;

    /** [lld] Enter the initial context with the signature and homes prepared. Source owns all immutable projected entries. */
    constructor(routine: owned<Routine>, homes: owned<Homes>) {
        design();
    }

    /** [lld] Append one native expression with its source range and return its routine-local index. */
    value(this: mut<Frame>, expression: owned<Expression>, site: SourceSite): uint32 {
        design();
    }

    /** [lld] Bind a native expression at its actual evaluation point before a later child emits statements. */
    keep(this: mut<Frame>, value: uint32): uint32 {
        design();
    }

    /** [lld] Return the completed routine or the first capability refusal. */
    finish(this: owned<Frame>): Routine | Refusal {
        design();
    }
}
