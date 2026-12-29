/** [lld]
 * Owns: Start and completion of the result object
 * Excludes: Whether completion is legal
 */

import { design } from "../../design.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { QuotedRead, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function building(frame: Frame): SlotId {
    design();
}

export function begin(frame: mut<Frame>, node: NodeId): void {
    design();
}

export function emptyObject(frame: mut<Frame>, row: TypedExpression): SlotId {
    design();
}

export function quotedInput(frame: mut<Frame>, row: TypedExpression, read: QuotedRead): SlotId {
    design();
}
