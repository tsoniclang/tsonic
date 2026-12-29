import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Context, Event, Outcomes } from "@program/targets/control/events";

/** [lld] Read the phase from the named statement or expression, including its own fault and source range. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Use Event.at(Event.index(active)). Shared alone compares waiting and closing chains including finalizer destination indices. */
export function outcomesAt(event: Event, active: Context): borrow<Outcomes, event> {
    design();
}

/** [lld] Use Event.at with the supplied local index, including Resumption.context at its pending event or FinalizeAt.context at its own enter event. */
export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    design();
}
