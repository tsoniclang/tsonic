/** [lld]
 * Owns: `??=`, `&&=` and `||=`
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Assignment } from "../../syntax/nodes/statement.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Settling } from "../rows/statements.js";

export function settle(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Assignment,
    reports: mut<Reports>,
): Settling | null {
    design();
}
