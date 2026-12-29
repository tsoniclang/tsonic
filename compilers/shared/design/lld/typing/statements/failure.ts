/** [lld]
 * Owns: `throw` and the error of a handler
 * Excludes: Where control goes
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Evaluation } from "../../syntax/nodes/statement.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type LocalId } from "../rows/locals.js";
import { Throw } from "../rows/statements.js";

export function thrown(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Evaluation,
    reports: mut<Reports>,
): Throw | null {
    design();
}

export function errorName(context: Context, rows: mut<TypedRows>, site: NodeId, type: TypeId): LocalId {
    design();
}
