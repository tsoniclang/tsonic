/** [lld]
 * Owns: What a statement releases at its end, and what it leaves in its scope
 * Excludes: Where control goes
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type Action, type StatementId } from "../rows/statements.js";

export function uncertain(context: mut<Context>, type: TypeId): boolean {
    design();
}

export function leaves(context: mut<Context>, rows: TypedRows, first: uint32, root: ExpressionId | null): boolean {
    design();
}

export function holds(context: mut<Context>, rows: TypedRows, action: Action): boolean {
    design();
}

export function release(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: StatementId,
    first: uint32,
    reports: mut<Reports>,
): void {
    design();
}

export function ended(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    first: uint32,
    reports: mut<Reports>,
): void {
    design();
}
