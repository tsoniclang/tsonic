/** [lld]
 * Owns: Direct phase and context reads in the current activation.
 * Excludes: Ordering numeric point positions or deriving possible exits.
 */

import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { borrow, uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Event, Outcomes } from "@program/targets/control/events";

/** [lld] Read the indicated statement or expression and its events at point.phase. The point must name this exact event and owner. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Use the sole answer directly or the supplied context position. Distinguish absent, impossible, continue and transfer for each signal. Delegate the checked read to Event.at. Never treat a context index as a stack depth. */
export function outcomesAt(event: Event, context: uint32): borrow<Outcomes, event> {
    design();
}
