/** [lld]
 * Owns: The static orders written at an atomic action
 * Excludes: The pairs that are permitted: `types/builtins/orders`
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type BuiltIn } from "../../types/builtins/operations.js";
import { OrderChoice } from "../../types/builtins/orders.js";
import type { Context } from "../context/context.js";

export function wordOrders(
    context: mut<Context>,
    op: BuiltIn,
    head: NodeId,
    list: NodeId,
    reports: mut<Reports>,
): OrderChoice | null {
    design();
}
