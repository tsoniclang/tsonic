/** [lld]
 * Owns: Direct phase and context reads in the current activation.
 * Excludes: Ordering numeric point positions or deriving possible exits.
 */

import { design } from "../../../design.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import type { borrow, mut, uint32 } from "@platform/core";
import type { Frame } from "./frame.js";
import type { NativeGroup } from "@program/targets/control/cleanup";
import type { Source } from "./source.js";
import type { Disposition, Signal, SelectedBody } from "@program/targets/control/bodies";
import type {
    Event,
    FinalizeAt,
    Outcome,
    Outcomes,
    Pending,
    Resumption,
    Suspension,
} from "@program/targets/control/events";

/** [lld] Read the indicated statement or expression and its events at point.phase. The point must name this exact event and owner. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Use the supplied entry index on its own event. Resolve a different event by its Event.index with the active entry context. */
export function contextIndex(body: SelectedBody, event: Event, active: FinalizeAt | null): uint32 {
    design();
}

/** [lld] Read the selected answer. Distinguish absent, impossible, continue and transfer for each signal. */
export function outcomesAt(body: SelectedBody, event: Event, active: FinalizeAt | null): borrow<Outcomes, event> {
    design();
}

/** [lld] Use Resumption.context directly at the suspension point. Resolve another phase by that point's supplied context. */
export function deliveryAt(
    body: SelectedBody,
    event: Event,
    wait: Suspension,
    active: Resumption,
): borrow<Outcomes, event> {
    design();
}

/** [lld] Account for one emitted signal at the checked index or the one group serving this site. */
export function handled(frame: mut<Frame>, page: Source, event: Event, signal: Signal, how: Disposition): void {
    design();
}

/** [lld] Record the emitted branch, ordinary continuation or selected impossibility at its owning operation. */
export function written(frame: mut<Frame>, page: Source, event: Event, signal: Signal, outcome: Outcome | null): void {
    design();
}

/** [lld] Native test edge to a point without outstanding projected work. Never covers errors, close or replacement. */
function nativeEdge(frame: mut<Frame>, page: Source, event: Event, signal: Signal, row: uint32 | NativeGroup): void {
    design();
}

/** [lld] At the selected predicate account for yes and no in the native test. No completion or global event sweep. */
export function testEdges(frame: mut<Frame>, page: Source, at: Point | null): void {
    design();
}

/** [lld] Account for the left outcome at the supplied leave point of a native transfer. */
export function writtenExit(frame: mut<Frame>, page: Source, at: Point): void {
    design();
}

/** [lld] A fused return installs its value before its own leave. Read both points from ReturnValue. */
export function writtenReturn(frame: mut<Frame>, page: Source, id: StatementRef): void {
    design();
}

/** [lld] Register the native shortening operation in every group only when no group needs projected replacement work. */
export function nativeReplacement(frame: mut<Frame>, page: Source, event: Event): boolean {
    design();
}

/** [lld] Only a constructor's own receiver stays in its home while its pending return crosses a finalizer. */
export function returningReceiver(body: SelectedBody, pending: Pending): boolean {
    design();
}
