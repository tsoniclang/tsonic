/** [lld]
 * Owns: Selection of a type test, presence check and matched alternatives
 * Excludes: Union normalization
 * Ask the shared condition machinery when a pattern requests public fields. Retain the exact
 * partition for the observed region only.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";

export class Pattern implements ImplicitlyCopyable {
    readonly callee: NodeId;
    readonly annotation: NodeId;
    readonly type: TypeId;
    readonly shape: boolean;

    constructor(callee: NodeId, annotation: NodeId, type: TypeId, shape: boolean) {
        design();
    }

    static select(
        context: mut<Context>,
        callee: NodeId,
        list: NodeId | null,
        shape: boolean,
        reports: mut<Reports>,
    ): Pattern | null {
        design();
    }

    static of(
        context: mut<Context>,
        callee: NodeId,
        annotation: NodeId,
        shape: boolean,
        reports: mut<Reports>,
    ): Pattern | null {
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

    test(
        context: mut<Context>,
        rows: mut<TypedRows>,
        node: NodeId,
        id: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}

export function absenceTest(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    operand: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}
