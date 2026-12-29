/** [lld]
 * Owns: Start and completion of the result object
 * Excludes: Whether completion is legal
 */

import { design } from "../../design.js";
import type { Quoted } from "../../core/operations/build.js";
import type { SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { QuotedRead, TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function building(frame: Frame): SlotId {
    design();
}

/** [lld] Introduce the constructor receiver before its first field installation. */
export function begin(frame: mut<Frame>, node: NodeId): void {
    design();
}

/** [lld] Begin a construction with no fields. The caller supplies its shared completion. */
export function emptyObject(frame: mut<Frame>, row: TypedExpression): SlotId {
    design();
}

/** [lld] Return the emitted operation. Its slot and quotation are authoritative for both products. */
export function quotedInput(frame: mut<Frame>, row: TypedExpression, read: QuotedRead): Quoted {
    design();
}
