/** [lld]
 * Owns: Iterative descent and return along expression chains
 * Excludes: A second type decision, the steps of a call
 * Build a canonical term for a checked extent by following immutable definitions. The selected
 * callable, actuals, receiver, captures, conversions, result and operands matter. Keep one request
 * per reached use. Refuse a dependency that cannot be named in an escaping signature. Preserve the
 * execution order of all nonconstant children.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../rows/body.js";
import { Fallback } from "../choices/coalesce.js";
import { OperatorUse } from "../calls/calls.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Request } from "../choices/operands.js";

export function checkExpression(
    context: mut<Context>,
    rows: mut<TypedRows>,
    start: Request | OperatorUse | Fallback,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export function sizes(context: mut<Context>, rows: mut<TypedRows>, target: NodeId, reports: mut<Reports>): void {
    design();
}

export function selectPath(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    root: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export function acknowledgedWrite(context: Context, node: NodeId): NodeId | null {
    design();
}
