/** [lld]
 * Owns: the destinations after all parts, and a place that is there twice
 * Excludes: taking parts
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Assignment } from "../../syntax/nodes/statement.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import type { Sequence } from "../rows/statements.js";

export function distribute(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Assignment,
    reports: mut<Reports>,
): Sequence | null {
    design();
}
