/** [lld]
 * Owns: rounds of arrows and their equations
 * Excludes: trials between candidates
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { ArrowSite } from "../closures/captures.js";
import type { Context } from "../context/context.js";
import type { Inference } from "../inference/inference.js";

export class ArrowResults {
    constructor() {
        design();
    }

    add(this: mut<ArrowResults>, site: ArrowSite, pattern: TypeId, argument: NodeId): void {
        design();
    }

    solve(
        this: mut<ArrowResults>,
        context: mut<Context>,
        rows: mut<TypedRows>,
        solution: mut<Inference>,
        reports: mut<Reports>,
    ): boolean {
        design();
    }
}
