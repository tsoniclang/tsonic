/** [lld]
 * Owns: Direct phase and context reads in the current activation.
 * Excludes: Ordering numeric point positions or deriving possible exits.
 */

import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { borrow, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Event, FinalizeAt, Outcomes, Resumption, Suspension } from "@program/targets/control/events";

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
