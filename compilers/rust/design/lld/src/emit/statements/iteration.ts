/** [lld]
 * Owns: Native phases of a traversal, including the close edge.
 * Excludes: Testing whether loop code mutates an input or recovering an induction variable.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

/** [lld] Request once per round. Use the prepared iterator or selected ordinary cursor call and honor any pending delivery. */
export function request(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}

/** [lld] Lend, copy or consume at deliver.point. Initialize the selected index in this same visit only when present. */
export function deliver(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    design();
}

/** [lld] Follow the exhausted exit without creating or ending a phantom item. */
export function exhaust(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Use the selected close and its replacement error at a stop, early exit or cancelled request. Never repeat a close. */
export function close(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}
