/** [lld]
 * Owns: a new name in a body with its first value
 * Excludes: patterns
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { Declaration } from "../rows/statements.js";

export function present(
    context: Context,
    rows: TypedRows,
    value: ExpressionId,
    name: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

export class NewName implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly name: NodeId;
    readonly type: TypeId;
    readonly mode: PassingMode;
    readonly mutable: boolean;

    constructor(site: NodeId, name: NodeId, type: TypeId, mode: PassingMode, mutable: boolean) {
        design();
    }

    bind(
        context: mut<Context>,
        rows: mut<TypedRows>,
        expression: ExpressionId,
        reports: mut<Reports>,
    ): Declaration | null {
        design();
    }
}
