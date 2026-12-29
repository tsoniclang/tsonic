/** [lld]
 * Owns: The source and the item of a loop over values, and the operand of `yield*`
 * Excludes: Rounds of a loop
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { ForEach } from "../../syntax/nodes/statement.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { type LocalId } from "../rows/locals.js";
import { type Bound, Relaying } from "../rows/statements.js";

export class Visited implements ImplicitlyCopyable {
    readonly source: ExpressionId;
    readonly element: TypeId;
    readonly bound: Bound | null;
    readonly holds: boolean;

    private constructor(source: ExpressionId, element: TypeId, bound: Bound | null, item: NodeId, holds: boolean) {
        design();
    }

    static check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        data: ForEach,
        reports: mut<Reports>,
    ): Visited | null {
        design();
    }

    waits(context: Context, rows: TypedRows): boolean {
        design();
    }

    pattern(context: Context): NodeId | null {
        design();
    }

    declare(context: Context, rows: mut<TypedRows>): LocalId {
        design();
    }
}

/** [lld]
 * Keep the producer, suspension and element checks of delegation. Determine
 * implicit copy of the delivered element with the ordinary copy relation.
 * A move-only element is transferred. It need not provide a copy operation.
 */
export function relayed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    source: NodeId,
    annotation: NodeId,
    reports: mut<Reports>,
): Relaying | null {
    design();
}
