/** [lld]
 * Owns: `Start`, `Await`, `Yield` and the copies of inputs for an async body
 * Excludes: Rules
 */

import { design } from "../../design.js";
import type { Taken } from "../../core/storage/place.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Locals } from "../../typing/rows/locals.js";
import type { Yielding } from "../../typing/rows/statements.js";
import { type Frame } from "../frame/frame.js";

export function start(frame: mut<Frame>, generator: NodeId | null): void {
    design();
}

export function own(frame: mut<Frame>, locals: Locals): void {
    design();
}

export function wait(frame: mut<Frame>, row: TypedExpression, task: Taken | null): SlotId | null {
    design();
}

export function give(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Yielding, given: Taken | null): void {
    design();
}
