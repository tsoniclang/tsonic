/** [lld]
 * Owns: Selection of a move, a copy or a loan for a given use
 * Excludes: Conflicts between two uses
 * Ownership checks take the expression id, so that a grant can consult the facts of
 * the one place being used. Copying a declared input uses the lexical scope alone.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export class Explicit implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly callee: NodeId;
    readonly source: NodeId;
    readonly moving: boolean;

    constructor(node: NodeId, callee: NodeId, source: NodeId, moving: boolean) {
        design();
    }

    /** [lld] Relate an invalid move or clone of a quotation to the name that supplied the checked arrow. */
    select(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        design();
    }
}

export function takeCallee(
    context: Context,
    rows: mut<TypedRows>,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export function lasting(context: Context, rows: TypedRows, source: ExpressionId, reports: mut<Reports>): boolean {
    design();
}

export function copiesInput(
    context: Context,
    signature: TypeId,
    position: uint32,
    site: Span,
    reports: mut<Reports>,
): boolean {
    design();
}

export function writableInput(context: Context, rows: TypedRows, value: TypedExpression, type: TypeId): boolean {
    design();
}

export class Grant implements ImplicitlyCopyable {
    readonly mode: PassingMode;
    readonly type: TypeId;

    private constructor(mode: PassingMode, type: TypeId, argument: boolean, parameter: NodeId | null) {
        design();
    }

    static binding(mode: PassingMode, type: TypeId): Grant {
        design();
    }

    static argument(mode: PassingMode, type: TypeId, parameter: NodeId | null): Grant {
        design();
    }

    source(rows: TypedRows, id: ExpressionId): ExpressionId {
        design();
    }

    accepts(context: Context, rows: TypedRows, given: ExpressionId, reports: mut<Reports>): boolean {
        design();
    }

    direct(context: Context, rows: TypedRows, id: ExpressionId, written: NodeId, reports: mut<Reports>): boolean {
        design();
    }
}
