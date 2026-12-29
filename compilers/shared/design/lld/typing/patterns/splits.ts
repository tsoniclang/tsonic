/** [lld]
 * Owns: finding the split behind a pattern, its two names and their type
 * Excludes: patterns that take values
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type Steps } from "./steps.js";

export function halvesOf(context: Context, pattern: NodeId, source: NodeId): NodeId | null {
    design();
}

export function splits(rows: TypedRows, id: ExpressionId): boolean {
    design();
}

export class Halving implements ImplicitlyCopyable {
    constructor(pattern: NodeId, annotation: NodeId | null, variable: boolean) {
        design();
    }

    bind(
        context: mut<Context>,
        rows: mut<TypedRows>,
        steps: mut<Steps>,
        call: ExpressionId,
        reports: mut<Reports>,
    ): void {
        design();
    }
}
