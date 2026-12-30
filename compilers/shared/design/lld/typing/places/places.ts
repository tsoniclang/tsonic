/** [lld]
 * Owns: Source places, roots, projections and the rights of the last step
 * Record a scoped read on the chosen expression before leaving its arm. A
 * union view has its own narrowed type. A read without evidence needs no row.
 * Excludes: Which fields have values
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, DirectCall, type TypedExpression, ValueCall, type Meaning } from "../rows/expressions.js";
import { Rights } from "../rows/field-rows.js";

export function refine(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}

export function calledSignature(rows: TypedRows, call: DirectCall | ValueCall): TypeId {
    design();
}

export function mayLend(meaning: Meaning): boolean {
    design();
}

export function rights(context: Context, rows: TypedRows, value: TypedExpression): Rights {
    design();
}

export function writable(context: Context, rows: TypedRows, left: TypedExpression, reports: mut<Reports>): boolean {
    design();
}
