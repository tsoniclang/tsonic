/** [lld]
 * Owns: Boolean contexts, conditional arms and short circuit facts
 * Excludes: Ownership validity
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type CompareSubject } from "../../types/domains/operators.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";

export function condition(context: Context, operand: TypedExpression, reports: mut<Reports>): boolean {
    design();
}

export class Join implements ImplicitlyCopyable {
    readonly type: TypeId | null;
    readonly yes: ExpressionId;
    readonly no: ExpressionId;

    constructor(type: TypeId | null, yes: ExpressionId, no: ExpressionId) {
        design();
    }
}

export class ChoiceSite implements ImplicitlyCopyable {
    constructor(node: NodeId, expected: TypeId | null, waits: boolean) {
        design();
    }

    join(
        context: mut<Context>,
        rows: mut<TypedRows>,
        yes: ExpressionId,
        no: ExpressionId,
        reports: mut<Reports>,
    ): Join | null {
        design();
    }
}

export function equality(
    context: mut<Context>,
    left: TypedExpression,
    right: TypedExpression,
    reports: mut<Reports>,
): CompareSubject | TypeId | null {
    design();
}
