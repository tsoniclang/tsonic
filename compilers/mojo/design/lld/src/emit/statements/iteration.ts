/** [lld]
 * Owns: Native phases of a traversal, including the close edge.
 * Excludes: Testing whether loop code mutates an input or recovering an induction variable.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

/** [lld] Request once per round. The enclosing traversal owns the loop boundary and onBreak. Finish the native close before forwarding an outer jump. For Cursor, source.save names the receiver initialized once before the loop. Its advance call already addresses that binding. Allocate a native counter only for indexed elements. Honor any pending delivery. */
export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}

/** [lld] Lend, copy or consume at deliver.point. Initialize the selected index in this same visit only when present. An element names a place to move from. A cursor has already produced an owner through take(), as has a delivered producer result. Transfer the result directly and never take from its temporary again. */
export function deliver(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    design();
}

/** [lld] Follow the exhausted exit without creating or ending a phantom item. */
export function exhaust(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Use the selected close and its replacement error at a stop, early exit or cancelled request. Never repeat a close. */
export function close(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}
