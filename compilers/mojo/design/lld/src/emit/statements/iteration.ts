/** [lld] An element of a collection is a place. For a read of a complete union, bind that place with the same carrier as a local read. A native loop variable is itself that reference. An indexed loop binds the reference before advancing. Use the loan of an arm only where the shared supply or storage requires a view. */
/** [lld] For a scalar traversal characterat reads a StringSpan, using the same bytes for the length check and the scalar read. The source is lent through the last iteration. Advance by the decoded width before the next iteration. */
/** [lld]
 * Owns: Native phases of a traversal, including the close edge.
 * Excludes: Testing whether loop code mutates an input or recovering an induction variable.
 */

import type { Id } from "@base/identity/id";
import { design } from "../../../design.js";
import type { Traversal } from "@core/bodies/statements";
import type { Point, BindingRef } from "@core/bodies/structure";
import type { mut, ImplicitlyCopyable } from "@platform/core";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { Binding } from "../../tree/binding.js";

/** [lld] Lend, copy or consume at deliver.point. Initialize the selected index in this same visit only when present. An element names a place to move from. For a read-only iteration binding of union type over Elements, use the ordinary lentValue operation with its selected loan form at the current subscript. Leave a mutable place and an existing cursor loan intact. A cursor has already produced an owner through take(), as has a delivered producer result. Transfer the result directly and never take from its temporary again. A borrowed cursor result is an optional loan. Expose its pointer when delivering the item to its selected binding. For a saved cursor, keep the request inside the fresh part of the iteration and resume after delivery. */
export function deliver(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    design();
}

/** [lld] Follow the exhausted exit without creating or ending a phantom item. Record exhausted or completed as supplied. Account for a request failure at propagation or explicit protection. Separate Request.exhausted from the subsequent Leave.left. Follow the former and apply the latter’s cleanup. The native loop supplies the break. A suspended request still owns its failure at request, before successful delivery at resume. */
export function exhaust(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Use the selected close and its replacement error at a stop, early exit or cancelled request. Never repeat a close. */
export function close(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Evaluate the native advance exactly once. Use its declared failure transfer, or a native impossible-failure handler if the typed outcome rules out failure despite the ABI. A request yields an optional address. Receive the actual request or delivery point from the caller. Shared represents delegation as a traversal with an ordinary item offer. */
function answer(reading: Reading, frame: mut<Frame>, point: Point, advance: ExpressionId): ExpressionId {
    design();
}

/** [lld] Initialize one progress location. A supplied position lives in its selected home. Without one only an ordinary local index is needed. */
function progress(reading: Reading, frame: mut<Frame>, id: BindingRef | null, text: boolean): ExpressionId {
    design();
}

/** [lld] A saved position may live over a wait. Only a plain request and a bare exhaustion break allow a native header. */
export class Round implements ImplicitlyCopyable {
    readonly held: boolean;
    readonly test: ExpressionId | null;
    constructor(held: boolean, test: ExpressionId | null) {
        design();
    }
}

/** [lld] Open the loop up to the installed item. Return the native condition for an index or offset whose exhaustion does nothing but break. Preserve the checked exit and explicit test for all other requests. */
export function nextItem(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): Round {
    design();
}

/** [lld] Opens the body of a native `for` up to the installed item. The answer is the name that the loop binds. direct says that the item has no home of its own. */
export function eachItem(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    direct: boolean,
): Id<Binding> {
    design();
}

/** [lld] Opens the native loop over a producer up to the installed item. The producer is back in its Keep before the body starts, so that an exit of the body finds it. */
export function producedItem(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}
