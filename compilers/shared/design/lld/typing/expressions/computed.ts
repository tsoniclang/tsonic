/** [lld]
 * Owns: the expression `code<F>(…)` in a definition
 * Must not: compute the text
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Syntax } from "../../syntax/tree/tree.js";
import type { TypedRows } from "../rows/body.js";
import type { Invocation } from "../calls/calls.js";
import type { Context } from "../context/context.js";
import { type ExpressionId } from "../rows/expressions.js";
import { MadeForm, type Require } from "./tasks.js";

export const textField = "text";
export const typesField = "types";

export function madeForm(
    context: mut<Context>,
    invocation: Invocation,
    callee: NodeId,
    reports: mut<Reports>,
): MadeForm | null {
    design();
}

export function refuseMade(syntax: Syntax, rows: TypedRows, first: uint32, reports: mut<Reports>): boolean {
    design();
}

export function required(
    context: mut<Context>,
    rows: mut<TypedRows>,
    task: Require,
    operand: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    design();
}
