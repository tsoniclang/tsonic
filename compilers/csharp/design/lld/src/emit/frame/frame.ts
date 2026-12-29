import { design } from "../../../design.js";
import type { Homes } from "./bindings.js";
import type { Routine } from "../../tree/routine.js";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Context } from "@program/targets/control/events";
import type { Refusal, SourceSite } from "@program/rows/program";
import type { Expression } from "../../tree/expression.js";

/** [lld] One native routine, its current lexical block and the exact selected cleanup context. */
export class Frame {
    readonly homes: Homes;
    readonly cleanup: Cleanup;
    routine: Routine;
    context: Context;
    issue: Refusal | null;

    /** [lld] Enter the initial context with the signature, homes and projected entries prepared. */
    constructor(routine: owned<Routine>, homes: owned<Homes>, cleanup: owned<Cleanup>) {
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
