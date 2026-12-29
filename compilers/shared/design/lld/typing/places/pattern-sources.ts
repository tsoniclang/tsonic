/** [lld]
 * Owns: whether a pattern has a place or a new value, which types have such parts, and which can be taken apart
 * Excludes: order
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export function lends(context: Context, rows: TypedRows, id: ExpressionId): boolean {
    design();
}

export function stands(rows: TypedRows, id: ExpressionId): boolean {
    design();
}

export function divisible(context: Context, type: TypeId, named: boolean): boolean {
    design();
}

export function refuseParts(
    context: Context,
    pattern: NodeId,
    named: boolean,
    row: TypedExpression,
    reports: mut<Reports>,
): void {
    design();
}

export function fieldCount(context: Context, type: TypeId): uint32 {
    design();
}

export function fieldType(
    context: mut<Context>,
    type: TypeId,
    position: uint32,
    site: NodeId,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

export function publicName(context: Context, type: TypeId, position: uint32): string | null {
    design();
}

export function accessibleField(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): boolean {
    design();
}

export function fieldPlace(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): uint32 | null {
    design();
}

export function separable(context: Context, type: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    design();
}
