/** [lld]
 * Owns: Constructor selection, receiver and result context
 * Excludes: Field initialization on a path
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import { type ComputedFunction, Constructor, Routine } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { type TypedRows } from "../rows/body.js";
import type { Context, Output } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";

export function checkConstructors(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    design();
}

export function enclosingType(context: Context): TypeId {
    design();
}

export function bindInputs(
    context: Context,
    data: Routine | Constructor | ComputedFunction,
    rows: mut<TypedRows>,
): Output {
    design();
}

export function receiver(
    context: Context,
    rows: mut<TypedRows>,
    node: NodeId,
    reports: mut<Reports>,
): ExpressionId | null {
    design();
}
