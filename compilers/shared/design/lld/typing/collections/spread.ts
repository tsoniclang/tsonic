/** [lld]
 * Owns: A list from elements and the parts of other lists, `[first, ...names]`
 * Excludes: What the elements say about a type parameter
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { ArrayLiteral } from "../../syntax/nodes/expression.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";

export function spreadAt(syntax: Syntax, element: NodeId): boolean {
    design();
}

export function elementNode(syntax: Syntax, element: NodeId): NodeId {
    design();
}

export function spreads(syntax: Syntax, node: NodeId, data: ArrayLiteral): boolean {
    design();
}

export function listOf(context: mut<Context>, element: TypeId): TypeId {
    design();
}

export function sourceElement(context: Context, source: TypedExpression, reports: mut<Reports>): TypeId | null {
    design();
}

export class SpreadList implements ImplicitlyCopyable {
    readonly input: Destination;
    readonly lent: TypeId;

    private constructor(input: Destination, lent: TypeId, result: TypeId) {
        design();
    }

    static of(context: mut<Context>, element: TypeId): SpreadList {
        design();
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        given: mut<IdList<TypedExpression>>,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}

export function spreadIn(context: mut<Context>, node: NodeId, array: TypeId, reports: mut<Reports>): SpreadList | null {
    design();
}
