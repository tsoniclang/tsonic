/** [lld]
 * Owns: The type `Error`, `new Error(text)`, and which typed expressions can fail
 * Excludes: Where control goes
 * Use the selected requirement signature to account for the failure of a call. No separate exception
 * rule for operator bounds. Preserve failures from observing a tested expression even when one edge
 * becomes impossible.
 */

import { design } from "../../design.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId, type Meaning } from "../rows/expressions.js";
import { Destination } from "../places/findings.js";

export function errorType(context: mut<Context>): TypeId {
    design();
}

export function canFail(context: mut<Context>, meaning: Meaning): boolean {
    design();
}

export class NewError implements ImplicitlyCopyable {
    readonly input: Destination;

    private constructor(input: Destination, type: TypeId) {
        design();
    }

    static select(context: mut<Context>): NewError {
        design();
    }

    apply(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}
