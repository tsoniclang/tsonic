/** [lld]
 * Owns: Traversal of a single callable in context
 * Excludes: Lowering
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type owned } from "../../platform/core.js";
import { TypedBody, TypedRows } from "../rows/body.js";
import type { Bodies, Context, Output } from "../context/context.js";
import { type Unresolved } from "../rows/returned.js";

export class ArrowBodies implements Bodies {
    constructor() {
        design();
    }

    arrow(context: mut<Context>, inputs: owned<TypedRows>, output: Output, reports: mut<Reports>): TypedBody | null {
        design();
    }
}

/** [lld]
 * Within one callable remember the loop depth at entry to the innermost
 * finalizer. Restore the previous boundary on leaving it. Check even
 * unreachable statements. Report FINALLY01 on a return with a boundary,
 * or a loop exit whose resolved target is outside that boundary. Keep
 * LOOP01 for a missing loop and SWITCH03 for an unlabelled case break.
 * With a boundary report FINALLY02 at any yield or delegation, regardless of reachability,
 * suspension in the protected body or whether the sequence is asynchronous.
 * Nested functions start without a boundary. Check generic definitions
 * before instantiation.
 * Thread each clause through Cases in order, including nested switches.
 * Only the final round owns arm lists. Preserve the original statement kind
 * for each conditional, loop, traversal, handler and jump.
 */
export function checkBody(context: mut<Context>, reports: mut<Reports>): TypedBody | Unresolved | null {
    design();
}
