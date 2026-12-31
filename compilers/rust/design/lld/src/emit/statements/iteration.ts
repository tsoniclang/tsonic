/** [lld]
 * Owns: Native phases of a loop or traversal, including the close edge.
 * A producer cursor that wraps a held initializer in Some must keep the original declaration and its references.
 * Get the primary word of each synthetic role from shared.
 * A borrowed union item binds the iterator or cursor reference directly for a whole binding.
 * Only a view binding needs a separate handoff. Both forms suppress an element copy.
 * Excludes: Testing whether loop code mutates an input or recovering an induction variable.
 */

import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { Block } from "../../tree/block.js";
import type { Binding } from "../../tree/binding.js";
import type { Traversal as NativeLoop } from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Loop, Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

/** [lld] Keep the body boundary before the step if a local could require an end or distinct backing there. */
export function scopeBeforeStep(frame: Frame, page: Source, body: Block): boolean {
    design();
}

/** [lld] Pass only the current loop, its source and its optional producer cursor to the next request. */
export class TraversalInput implements ImplicitlyCopyable {
    readonly label: uint32;
    readonly source: ExpressionId;
    readonly cursor: Id<Binding> | null;
    constructor(label: uint32, source: ExpressionId, cursor: Id<Binding> | null) {
        design();
    }
}

/** [lld] Use the shared traversal slot for the optional continuation when its adjacent plain save is consumed here. This keeps its shared name, identity and close path. For separate or guarded storage keep a fresh continuation and redirect the old place. Collection traversal has a separate iterator construction after the request edges are settled. */
export function producerCursor(
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): Id<Binding> | null {
    design();
}

/** [lld] Borrow a concrete synchronous iterator mutably for each request. Keep a delegate across offers. Use the consuming successor only at an erased boundary. Preserve close on exhaustion, consumer exit and failed conversion, including a replacing failure. */
/** [lld] Request once per round. Use the prepared iterator or selected ordinary cursor call and honor any pending delivery. Only the changing array or list form needs an index home. Strip a temporary immediate address of a simple variable before native indexing. */
export function request(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    iteration: TraversalInput,
): NativeLoop | null {
    design();
}

/** [lld] Enter the selected delivery outcome without creating a read of the item. The request initializes the item and any selected index. */
export function deliver(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Follow the exhausted exit without creating or ending a phantom item. */
export function exhaust(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    label: uint32,
): void {
    design();
}

/** [lld] Use the selected close and its replacement error at a stop, early exit or cancelled request. Never repeat a close. */
export function close(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    design();
}

/** [lld] Whether the loop can begin: its body or its test is reachable. Otherwise the initial statement never ends, and Rust would warn about code after it. */
export function starts(page: Source, loop: Loop<Use>): boolean {
    design();
}

/** [lld] Evaluate a reachable loop test once. Return a direct while condition or emit the test and its selected false departure at this position. */
export function loopTest(frame: mut<Frame>, page: Source, loop: Loop<Use>, label: uint32): ExpressionId | null {
    design();
}
