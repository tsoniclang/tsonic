/** [lld]
 * Owns: the pin, the loan, the `Split` and the names
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { Splitting } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Evaluate the selected source and split position once. For a placed
 * source, record the same access on its occurrence and on the loan
 * acquired after evaluating the position. Record both rights,
 * the two binding identities and the exact begin and end of their interval.
 * If the source or position never returns, end evaluation at that child.
 * Preserve earlier operands and open no interval.
 */
export function split(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Splitting): void {
    design();
}
