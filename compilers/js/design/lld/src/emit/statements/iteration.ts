import type { Binding } from "../../tree/binding.js";
import type { Variable } from "../../tree/statement.js";
import type { Id } from "@base/identity/id";
import type { Shape } from "../../layout/model/shape.js";
import type { ExpressionId } from "../frame/expression.js";
import { design } from "../../../design.js";
import type { mut, ImplicitlyCopyable } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Loop, Cursor, Sequence, Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Stored } from "../frame/address.js";

/** [lld] Emit the selected iteration protocol with one source binding and no loop-body analysis. */
/** [lld] The selected traversal with its named request and exact access at delivery. */
export type Walk = Traversal<Use, Suspension, ItemDelivery>;

/** [lld] Bind the item and any supplied index at delivery. Preserve backing for an escaping or address-sensitive read loan. Only MoveValue consumes. A value that can be repeated stands for an item without a name of the author. */
export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    design();
}

/** [lld] Use a native item binding only for stable, private unpacked elements with no index, mutable cell, separate address or represented copy. */
export function nativeElements(frame: Frame, source: Source, loop: Walk, shape: Shape): boolean {
    design();
}

/** [lld] Use an explicit request for every cursor, for a producer whose saved source has an end that chooseLoops did not leave to the loop, or for work at a producer request or its suspension. These requests own their normal exhaustion inside the loop. */
export function controlledRequest(frame: Frame, source: Source, loop: Walk): boolean {
    design();
}

/** [lld] Before the first event of a sequence mark the scopes of its producer loops with loopLimit where closedByLoop holds and the request has no explicit work without their flags. */
export function chooseLoops(frame: mut<Frame>, source: Source, node: Sequence): void {
    design();
}

/** [lld] Mark one loop, or restore the limit of its scope. For a regionless end require quiet handoff and no explicit request work before delegation. */
function chooseLoop(frame: mut<Frame>, source: Source, loop: Walk): void {
    design();
}

/** [lld] Whether the request or its suspension has explicit work after a failure or at its completion. */
function requestWork(frame: Frame, source: Source, loop: Walk): boolean {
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

/** [lld] Evaluate the supplied cursor advance once and take its result whole. Save its whole result and key, complete the named request, then test for null at Cursor.advance.decision. On yes, exhaust and break. On no, complete the decision before delivery. Never repeat exhaustion after the loop. */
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

/** [lld] Native JavaScript header retained across the recursive body visit. */
export class Header implements ImplicitlyCopyable {
    /** [lld] The once-evaluated collection. */
    readonly sequence: ExpressionId;
    /** [lld] Element binding for a native for-of loop. */
    readonly iterator: Id<Binding> | null;
    /** [lld] Counter for indexed elements with its first value. */
    readonly index: Variable | null;
    /** [lld] Indexed comparison, absent for an explicit advance. */
    readonly test: ExpressionId | null;
    /** [lld] True when the explicit advance owns exhaustion. */
    readonly controlled: boolean;

    /** [lld] Keep the native loop operands until the body has supplied its exit labels. */
    constructor(
        sequence: ExpressionId,
        iterator: Id<Binding> | null,
        index: Variable | null,
        test: ExpressionId | null,
        controlled: boolean,
    ) {
        design();
    }
}

/** [lld] For an indexed traversal a whole local lent throughout may supply the same base name without proving stable elements. For Cursor the source’s Use.save has initialized the cursor home. The selected advance reads it directly, with no extra source read. Use native iteration for compatible stable elements, scalars or producers. Otherwise emit the selected request and caller-supplied advance child at its loop position. */
/** [lld] Use an explicit producer advance for a producer with request work or a selected close duty. This keeps next failure, exhaustion and early close distinct. Complete the cursor request after saving the whole returned value. At its supplied null test take exhaustion on null, otherwise deliver the selected item once. Exhaustion and abrupt close stay separate. */
export function request(frame: mut<Frame>, source: Source, loop: Walk, collection: Stored): Header {
    design();
}

/** [lld] Whether the variable of a native loop can be the item itself: no key, no change and no cell. */
function plainItem(frame: Frame, source: Source, loop: Walk): boolean {
    design();
}

/** [lld] Open an iterable of a library once and give the iterator to the owner of the traversal. When the collection stood for that owner without a declaration, restore the owner and declare it with the iterator. Otherwise assign the iterator to its home. */
function opened(frame: mut<Frame>, source: Source, loop: Walk, iterable: ExpressionId): ExpressionId {
    design();
}
