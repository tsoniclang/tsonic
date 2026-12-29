/** [lld]
 * Owns: Initializer, guarded body, step and targeted exits
 * Excludes: Loop analysis
 */

import { design } from "../../design.js";
import type { Point } from "../../core/bodies/structure.js";
import type { LoopId } from "../../core/storage/marks.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { ExpressionId } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Evaluate the loop test at its declared position. Link the exit choice
 * to the test child even when the continuing proof block is empty.
 * Return the point of the implicit break emitted in the false arm.
 * Return null if evaluation cannot complete and replaces the decision.
 */
export function guard(frame: mut<Frame>, rows: TypedRows, id: ExpressionId, loop: LoopId): Point | null {
    design();
}

/** [lld]
 * Use the proof loop selected by the crossed levels to name the enclosing
 * statement. Continue reaches the step or test and break reaches its exit.
 * Return the Leave of the jump itself, including a jump with no cleanup.
 */
export function jump(frame: mut<Frame>, node: NodeId, breaking: boolean, passed: uint32): Point {
    design();
}
