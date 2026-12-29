/** [lld]
 * Owns: Initializer, guarded body, step and targeted exits
 * Excludes: Loop analysis
 */

import { design } from "../../design.js";
import type { LoopId } from "../../core/storage/marks.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

export function guard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, loop: LoopId): void {
    design();
}

export function jump(frame: mut<Frame>, node: NodeId, breaking: boolean, passed: uint32): void {
    design();
}
