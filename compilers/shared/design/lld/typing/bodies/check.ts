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

export function checkBody(context: mut<Context>, reports: mut<Reports>): TypedBody | Unresolved | null {
    design();
}
