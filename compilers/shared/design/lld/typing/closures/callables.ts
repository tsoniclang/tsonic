/** [lld]
 * Owns: Whether a call of a function expression changes what it captured, where such a function can go, and the target
 *   of a call through a value
 * Excludes: Selection among declarations
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import type { LocalId } from "../rows/locals.js";
import { Grant } from "../places/transfers.js";

export function isFunction(context: Context, type: TypeId): boolean {
    design();
}

export function onlyReads(context: Context, rows: TypedRows, id: LocalId): boolean {
    design();
}

export function startReader(context: mut<Context>, rows: mut<TypedRows>, id: LocalId): void {
    design();
}

export function declareFunction(context: mut<Context>, rows: mut<TypedRows>, id: LocalId, value: ExpressionId): void {
    design();
}

export function emptied(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    site: Span,
    reports: mut<Reports>,
): void {
    design();
}

export function noteFunction(context: Context, rows: mut<TypedRows>, id: ExpressionId): ExpressionId {
    design();
}

export function settled(context: Context, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): boolean {
    design();
}

export function stored(
    context: Context,
    rows: TypedRows,
    target: ExpressionId,
    value: ExpressionId,
    reports: mut<Reports>,
): boolean {
    design();
}

export function factAfter(context: Context, rows: TypedRows, target: ExpressionId, value: ExpressionId): TypeId | null {
    design();
}

export class FunctionValue implements ImplicitlyCopyable {
    readonly callee: ExpressionId;
    readonly type: TypeId;

    constructor(callee: ExpressionId, type: TypeId) {
        design();
    }

    input(context: Context, position: uint32): Destination {
        design();
    }

    grant(context: Context, position: uint32): Grant {
        design();
    }
}
