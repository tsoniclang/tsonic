/** [lld]
 * Owns: `ThrowExit` and the error of a handler
 * Excludes: Releases
 */

import { design } from "../../design.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { Handler, Throw } from "../../typing/rows/statements.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Record a ThrowValue with the evaluated error and the exact Leave point. */
/** [lld]
 * Attach an available error at the throw's Leave. End a terminal
 * operand as Evaluate alone, without a throw or a leave point.
 */
export function thrown(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Throw): void {
    design();
}

/** [lld] Bind the received error in the handler scope. Keep an omitted name absent. */
export function caught(frame: mut<Frame>, rows: TypedRows, handler: Handler, type: TypeId): SlotId {
    design();
}
