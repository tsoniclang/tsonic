/** [lld]
 * Owns: express an assignment through user projections with ordinary declarations, calls and stores.
 * Evaluate the receiver and keys once in source order. Reserve the receiver while computing each
 * key and the replacement. Check built-in indexes before the first user projection as part
 * of resolving the receiver. A simple assignment evaluates all keys before the right operand
 * and resolves the path from the first user projection onward only at the store. An update
 * reads the old value through the paired operators with the selected type arguments.
 * Call the mutable operators only after the replacement succeeds and only on the storing path.
 * No temporary escapes the statement.
 * Excludes: resolving a new overload, deciding releases or choosing a target representation
 * Route both halves of an access through their proved requirements. Preserve the receiver, key,
 * prepared replacement and the correspondence between the read and writable result.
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
