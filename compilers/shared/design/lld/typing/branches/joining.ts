/** [lld]
 * Owns: The parts of a text that is joined, by `+`, `+=` or a template
 * Excludes: Opening one inside another
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export function joins(context: Context, left: TypedExpression, right: TypedExpression): boolean {
    design();
}

export function sound(context: Context, left: TypedExpression, right: TypedExpression, reports: mut<Reports>): boolean {
    design();
}

export function join(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    design();
}

export function woven(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    parts: IdList<TypedExpression>,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}
