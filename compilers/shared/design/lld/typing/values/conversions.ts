/** [lld]
 * Owns: Scalar constructor and explicit conversion rules
 * Excludes: Implicit widening
 * Retain conversions on open scalar choices and check the conversion on every allowed alternative. A
 * choice containing a nonscalar cannot pass by dropping that alternative.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type NumericDomain } from "../../names/declarations/standard.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";

export class ScalarCall implements ImplicitlyCopyable {
    readonly site: NodeId;
    readonly callee: NodeId;
    readonly target: NumericDomain;

    constructor(site: NodeId, callee: NodeId, target: NumericDomain) {
        design();
    }

    input(context: Context, node: NodeId): TypeId | null {
        design();
    }

    select(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        design();
    }
}

export class CharacterCall implements ImplicitlyCopyable {
    readonly site: NodeId;

    constructor(site: NodeId) {
        design();
    }

    codeInput(context: Context, node: NodeId): TypeId | null {
        design();
    }

    character(
        context: Context,
        rows: mut<TypedRows>,
        operand: ExpressionId,
        reports: mut<Reports>,
    ): ExpressionId | null {
        design();
    }
}
