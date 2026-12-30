/** [lld]
 * Owns: express an assignment through user projections with ordinary declarations, calls and stores.
 * Evaluate the receiver and keys once in source order. Reserve the receiver while computing each
 * key and the replacement. Resolve a built-in index before later keys and the right operand.
 * For a simple store, read only as far as the last such index. For an update, read the old
 * value. Use the paired operators with the selected type arguments for these reads. On the
 * storing path, call the mutable operators only after the replacement succeeds.
 * No temporary escapes the statement.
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
