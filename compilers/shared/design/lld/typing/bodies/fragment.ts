/** [lld]
 * Preserve an open static application as its selected call with typed inputs.
 * When the inputs close, use its specialization for the ordinary question body.
 * Responsibility: Check an initializer with its declared expectation or infer a result, then check its transfer to a
 *   result slot
 * Check a closed static result against its declared domain. Preserve char and exact string values in
 * verified fragments alongside the existing boolean and integer results.
 * A static binder is available inside a question only through its closed
 * application. Read by binder identity, including after following locals.
 * A runtime formal cannot be used to finish a signature.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { ModuleConstant } from "../../syntax/nodes/declaration.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { BodyResult, TypedBody, TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { Unresolved } from "../rows/returned.js";
import { Return, type StatementId } from "../rows/statements.js";

/** [lld] Form a single direct boolean call in the ordinary declaration context, preserving its typed operands. */
export function predicateTerm(
    context: mut<Context>,
    node: NodeId,
    expected: TypeId,
    reports: mut<Reports>,
): TypeId | null {
    design();
}

/** [lld] Bind the checked tree to the declaration. Both local and module quotes have no run-time initializer. */
export function declareQuote(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    reports: mut<Reports>,
): boolean {
    design();
}

export class Result {
    readonly output: BodyResult;
    readonly annotation: NodeId;

    constructor(output: BodyResult, annotation: NodeId) {
        design();
    }

    take(context: mut<Context>, rows: mut<TypedRows>, source: NodeId, id: ExpressionId, reports: mut<Reports>): Return {
        design();
    }
}

export function expressionBody(rows: mut<TypedRows>, source: NodeId, exit: StatementId): StatementId {
    design();
}

export function initializer(
    context: mut<Context>,
    node: NodeId,
    data: ModuleConstant,
    reports: mut<Reports>,
): TypedBody | Unresolved | null {
    design();
}

export function question(
    context: mut<Context>,
    node: NodeId,
    check: TypeId | null,
    reports: mut<Reports>,
): TypedBody | Unresolved | null {
    design();
}
