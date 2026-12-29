/** [lld]
 * Owns: Native phases of a traversal, including the close edge.
 * Excludes: Testing whether loop code mutates an input or recovering an induction variable.
 */

import type { StatementRef, Point, BindingRef } from "@core/bodies/structure";
import type { Offer, Traversal } from "@core/bodies/statements";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

/** [lld] Request once per round. The enclosing traversal owns the loop boundary and onBreak. Finish the native close before forwarding an outer jump. For Cursor, source.save names the receiver initialized once before the loop. Its advance call already addresses that binding. Use a byte cursor for Scalars and advance it by the UTF-8 width of the yielded code point. Elements advance one position using a UInt32 cursor matching counted. Save a Span by value since the view already carries the origin. A native for iterator binds a borrowed item as an exposed place. If the item needs its own frame field or guarded slot, deliver the iteration value into that selected home. Keep scalar byte cursors at native Int. Run exhausted only on the empty answer. Producer uses a consuming next(loop) for a synchronous generator or asks and arrived for an asynchronous generator. A successful answer gives the retained sequence address and one takeitem of the item type. Honor any pending delivery. When the direct exposed item was never requested as a native operand, leave For.binding empty. Preserve iteration, delivery, body and all exits. Use the native List iterator only for a Copyable element, using the same copy convention as the type declaration. Index other lists and deliver the selected place. Use the selected source.save directly for an acquired indexed source. For a resumable traversal initialize the selected position once before entry. Perform request, stop, delivery and increment only on a fresh iteration. Re-enter the body at its own continuation without replaying the request. The native index of a scalar traversal is the byte position, converted from its UInt32 home at the text boundary. Keep a step-local item and the instructions using it in the same native suite. Only separate delivery from its body when the selected item lives in a field. */
export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}

/** [lld] Lend, copy or consume at deliver.point. Initialize the selected index in this same visit only when present. An element names a place to move from. A cursor has already produced an owner through take(), as has a delivered producer result. Transfer the result directly and never take from its temporary again. A borrowed cursor result is an optional loan. Expose its pointer when delivering the item to its selected binding. For a saved cursor, keep the request inside the fresh part of the iteration and resume after delivery. */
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

/** [lld] Keep the owned producer in one vacancy-aware home. A pending request has moved its handle to the child chain. On a delivered item refill the same home before entering user code. A failed or exhausted request has no owner left. Close a held handle on an early exit. Reuse source.save when supplied. Its acquisition filled the home once. The child request, early-exit end and enclosing close all consume that physical occupant. */
function producer(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    design();
}
/** [lld] Evaluate the native advance exactly once. Use its declared failure transfer, or a native impossible-failure handler if the typed outcome rules out failure despite the ABI. A request yields an optional address. Receive the actual request or delivery point from the caller. A delegated request and a traversal share exactly one answer representation and failure path. */
function answer(reading: Reading, frame: mut<Frame>, point: Point, advance: ExpressionId): ExpressionId {
    design();
}

/** [lld] Initialize one progress location. A supplied position lives in its selected home. Without one only an ordinary local index is needed. */
function progress(reading: Reading, frame: mut<Frame>, id: BindingRef | null, text: boolean): ExpressionId {
    design();
}

/** [lld] Use the delegated Offer.value.save as the producer home. At the typed Request take the producer once. An absent answer executes the selected Leave cleanup and exits. On delivery restore the producer, take its item and pass that item through offer. Close uses the shared paused exit. Never forward the producer as an item or use the outward yield label to stand for an asynchronous request. */
export function relay(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    design();
}
