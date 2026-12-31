import type { BindingRef, Point, ScopeRef } from "@core/bodies/structure";
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld] Share one native end suffix for each ordered region in its lexical environment. */
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Cleanup, Ordered, OrderedStart } from "@program/targets/control/cleanup";

/** [lld] Write the suffix from start.index up to the exclusive native limit. Honor sampled conditions and before changes. Use nested finalizers to run remaining ends on failure and follow onFailure only after the suffix. */
export function writeOrdered(
    frame: mut<Frame>,
    source: Source,
    order: Ordered,
    start: OrderedStart,
    limit: uint32,
): void {
    design();
}

/** [lld] Select native layout for ordered regions. Reject native nesting when explicit successor, finalizer selection or onFailure work must follow an end. Read no statements or transfer sites to establish lifetime. */
export function nativeLimits(source: Source): Uint32Vector {
    design();
}

/** [lld] For a regionless source require every nonempty entry in this scope to name only this binding's infallible final end without guards or successor work. */
function terminalEnd(cleanup: Cleanup, scope: ScopeRef, owner: BindingRef): boolean {
    design();
}

/** [lld] Whether the native loop over this source ends it. Its ordered region has this one end or every nonempty entry of the regionless scope is a single unguarded terminal end of this binding, no explicit work follows it on any way out, and the end cannot fail. A flag of the end is the state that the native iterator has anyway. An end that can fail stays explicit, because a native loop keeps the failure of its body. */
export function closedByLoop(frame: Frame, source: Source, owner: BindingRef): boolean {
    design();
}

/** [lld] Whether no entry that ends this scope has explicit work after it. */
function lastWork(frame: Frame, source: Source, scope: ScopeRef): boolean {
    design();
}

/** [lld] Open each consecutive unconditional end at its exact activeFrom. Enter protects the whole scope. A declaration Point protects only the suffix following that completed acquisition. */
export function openEnd(frame: mut<Frame>, source: Source, scope: ScopeRef, at: Point | null): void {
    design();
}

/** [lld] Complete the native suffix from the innermost try outward. A throw in one end must unwind through every enclosing finally. */
export function closeEnds(frame: mut<Frame>, source: Source, scope: ScopeRef): void {
    design();
}
