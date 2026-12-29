/** [lld]
 * Owns: Whether a parameter takes the arms of a choice, and the choice as the parameter holds it
 * Excludes: The type that the arms have in common
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { Grant } from "../places/transfers.js";

export function common(types: Types, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
    design();
}

export function misfit(
    context: mut<Context>,
    rows: TypedRows,
    to: TypeId,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export function hides(rows: TypedRows, id: ExpressionId): boolean {
    design();
}

export function installed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}
