/** [lld]
 * Owns: An array, a list or a part as the slice that a place asks for, and whether it can change
 * Excludes: Checking the loan
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import { Grant } from "../places/transfers.js";

export function covers(types: Types, to: TypeId, from: TypeId): boolean {
    design();
}

export function writableArgument(context: Context, rows: TypedRows, id: ExpressionId, to: TypeId): boolean {
    design();
}

export function viewed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}

export function inside(
    context: Context,
    rows: TypedRows,
    node: NodeId,
    inputs: IdList<TypedExpression>,
    reports: mut<Reports>,
): boolean {
    design();
}
