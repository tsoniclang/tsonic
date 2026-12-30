/** [lld]
 * Owns: express an assignment through user projections with ordinary declarations, calls and stores.
 * Evaluate the receiver and keys once in source order. Reserve the receiver while computing each
 * key and the replacement. For an update, read with the matching read operators. On the path
 * that stores, call the mutable operators only after the replacement succeeds. Reuse the selected
 * type arguments, including for a requirement of an interface. No temporary escapes the statement.
 * Excludes: resolving a new overload, deciding releases or choosing a target representation
 */
import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Context } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { Combine, Extend, Sequence, Settling, Store, Update } from "../rows/statements.js";

export function projectedWrite(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    action: Store | Settling | Update | Extend | Combine,
    reports: mut<Reports>,
): Store | Settling | Update | Extend | Combine | Sequence | null {
    design();
}
