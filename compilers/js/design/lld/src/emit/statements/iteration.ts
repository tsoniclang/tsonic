import type { Shape } from "../../layout/model/shape.js";
import type { ExpressionId } from "../frame/expression.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Loop, Cursor, Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Stored } from "../frame/address.js";

/** [lld] Emit the selected iteration protocol with one source binding and no loop-body analysis. */
/** [lld] The selected traversal with its named request and exact access at delivery. */
export type Walk = Traversal<Use, Suspension, ItemDelivery>;

/** [lld] Bind the item and any supplied index at delivery. Preserve backing for an escaping or address-sensitive read loan. Only MoveValue consumes. */
export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    design();
}

/** [lld] Use a native item binding only for stable, private unpacked elements with no index, mutable cell, separate address or represented copy. */
export function nativeElements(frame: Frame, source: Source, loop: Walk, shape: Shape): boolean {
    design();
}

/** [lld] Use an explicit request for every cursor, for a retained producer or for work at a producer request or its suspension. These requests own their normal exhaustion inside the loop. */
export function controlledRequest(frame: Frame, source: Source, loop: Walk): boolean {
    design();
}

/** [lld] Emit the selected request completion for a native iterator and account separately for native request failure, wait failure and close. */
export function nativeRequest(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Check for emitted work exclusive to natural exhaustion. A source break skips this suffix. */
export function exhaustionWork(frame: Frame, source: Source, loop: Walk): boolean {
    design();
}

/** [lld] Consume the exhausted outcome on the request or suspension that supplies it. Then take the left outcome of the selected exhaustion point. Never advance or deliver another item. */
export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Arrange the explicit close child or equivalent native close on its designated exits. Preserve order and failure priority. */
export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Evaluate the supplied cursor advance once. Save its whole result and key, complete the named request, then test for null at Cursor.advance.decision. On yes, exhaust and break. On no, complete the decision before delivery. Never repeat exhaustion after the loop. */
export function advanceCursor(frame: mut<Frame>, source: Source, loop: Walk, cursor: Cursor<Use>): void {
    design();
}

/** [lld] Advance the retained producer once. Protect the request and its wait independently of the body. Take exhaustion on done and deliver only the value of a successful request. */
export function advance(frame: mut<Frame>, source: Source, loop: Walk, sequence: ExpressionId): void {
    design();
}

/** [lld] Emit a pretest or posttest at its selected phase. False takes the implicit exit. Only a true result rejoins the test before the next iteration. Use the native header expression for a quiet test with no prefix. Otherwise write a conditional break, taking the supplied Loop.exhausted leave only on false. */
export function loopTest(frame: mut<Frame>, source: Source, loop: Loop<Use>): ExpressionId | null {
    design();
}
