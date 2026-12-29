/** [lld]
 * Owns: Whether `await` and `yield` are allowed here, their operand and their type
 * Excludes: What lives across them
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { FunctionModifier } from "../../syntax/tokens/modifier.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import type { Locals } from "../rows/locals.js";
import { Yielding } from "../rows/statements.js";

export function suspension(context: Context): FunctionModifier | null {
    design();
}

export function ownInputs(context: Context, locals: mut<Locals>, site: Span, reports: mut<Reports>): void {
    design();
}

export function elementType(context: Context): TypeId | null {
    design();
}

export function refuse(context: Context, site: NodeId, reports: mut<Reports>): void {
    design();
}

export class AwaitSite implements ImplicitlyCopyable {
    constructor(node: NodeId, source: NodeId) {
        design();
    }

    take(context: Context, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        design();
    }
}

export class YieldSite implements ImplicitlyCopyable {
    readonly node: NodeId;

    constructor(node: NodeId, annotation: NodeId, element: TypeId | null) {
        design();
    }

    give(context: mut<Context>, rows: mut<TypedRows>, operand: ExpressionId, reports: mut<Reports>): Yielding | null {
        design();
    }
}
