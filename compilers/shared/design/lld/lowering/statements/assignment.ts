/** [lld]
 * Owns: First store and compound read, compute and write
 * Excludes: Deciding releases
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type Combine, Declaration, Extend, Settling, Store, Update } from "../../typing/rows/statements.js";
import type { Frame } from "../frame/frame.js";

export function assign(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Declaration | Store | Settling | Update | Extend | Combine,
): void {
    design();
}
