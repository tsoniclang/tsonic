import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Context, Event, Outcomes } from "@program/targets/control/events";

/** [lld] Read the phase from the named statement or expression, including its own fault and source range. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Use the single outcome or the exact waiting and closing case, distinguishing FinalizeAt.context even at the same destination, preserving impossible and inapplicable signals. */
export function outcomesAt(event: Event, active: Context): borrow<Outcomes, event> {
    design();
}

/** [lld] A paused resumption names the exact outcome by context index on its event. */
export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    design();
}
