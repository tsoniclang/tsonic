/** [lld]
 * A uint32 bitwise AND is at most either operand. With an unsigned literal mask smaller than a known fixed extent, omit the bound while retaining the evaluated selector and its effects. Never substitute the mask for the index.
 * Owns: Fixed extents, construction, literals, subscripts and `Index` checks
 * Excludes: Runtime representation
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Types } from "../../types/formation/formation.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type TypedExpression } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";

export function stored(
    context: mut<Context>,
    rows: mut<TypedRows>,
    input: Destination,
    given: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}

export class Collection implements ImplicitlyCopyable {
    readonly input: Destination;

    constructor(input: Destination, result: TypeId, fill: boolean) {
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

export function zeros(
    context: mut<Context>,
    node: NodeId,
    target: NodeId,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    design();
}

export function wanted(types: Types, expected: TypeId | null): TypeId | null {
    design();
}

export function lentElement(types: Types, expected: TypeId | null): TypeId | null {
    design();
}

export function asked(types: Types, expected: TypeId): TypeId | null {
    design();
}

export function countOf(context: mut<Context>, count: uint32): TypeId {
    design();
}

export function arrayOf(context: mut<Context>, element: TypeId, count: uint32): TypeId {
    design();
}

export function placed(
    context: Context,
    node: NodeId,
    array: TypeId,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    design();
}

export function measured(context: mut<Context>, element: TypeId, count: uint32): Collection {
    design();
}

export function gathering(
    context: mut<Context>,
    call: NodeId,
    input: Destination,
    count: uint32,
    reports: mut<Reports>,
): Collection | null {
    design();
}

export class Subscript implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId, trusted: boolean) {
        design();
    }

    select(
        context: Context,
        rows: mut<TypedRows>,
        base: ExpressionId,
        index: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}
