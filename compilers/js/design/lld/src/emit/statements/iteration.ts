import type { ExpressionId } from "../frame/expression.js";
/** [lld] Emit the selected iteration protocol with one source binding and no loop-body analysis. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Stored } from "../values/place.js";

/** [lld] The selected traversal with its named request and exact access at delivery. */
export type Walk = Traversal<Use, Suspension, ItemDelivery>;
/** [lld] For Cursor the source’s Use.save has initialized the cursor home. The selected advance reads it directly, with no extra source read. Use native iteration for compatible stable elements, scalars or producers. Otherwise emit the selected request and caller-supplied advance child at its loop position. */
/** [lld] Use an explicit producer advance for a producer with request work or a selected close duty. This keeps next failure, exhaustion and early close distinct. A cursor ends only on null. Exhaustion and abrupt close stay separate. */
export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): void {
    design();
}

/** [lld] Bind the item and any supplied index at delivery. Preserve backing for an escaping or address-sensitive read loan. Only MoveValue consumes. */
export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    design();
}

/** [lld] Use the exhaustion path without installing another item or repeating the last advance. */
export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Arrange the explicit close child or equivalent native close on its designated exits. Preserve order and failure priority. */
export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Advance the retained producer once. Protect the request and its wait independently of the body. Take exhaustion on done and deliver only the value of a successful request. */
function advance(frame: mut<Frame>, source: Source, loop: Walk, sequence: ExpressionId): void {
    design();
}
