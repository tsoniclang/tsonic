import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Cleanup } from "@program/targets/control/cleanup";
import type { Context, Event, Outcomes } from "@program/targets/control/events";

/** [lld] Read the phase from the named statement or expression, including its own fault and source range. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] For local work only. A single row applies directly. For one Cleanup.nativeGroups group use its representative and leave the incoming transfer with the CLR or the explicit join. For distinct work use Event.index(active) at this event. Never use the representative to resume a waiting transfer. */
export function outcomesAt(event: Event, active: Context, cleanup: Cleanup): borrow<Outcomes, event> {
    design();
}

/** [lld] Use Event.at with the supplied local index, including Resumption.context at its pending event or FinalizeAt.context at its own enter event. */
export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    design();
}
