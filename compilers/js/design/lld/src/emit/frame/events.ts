import type { Cleanup } from "@program/targets/control/cleanup";
/** [lld] Read the point attached to the selected construct. Numeric positions only index one family of one stamped body. */
import { design } from "../../../design.js";
import type { Point } from "@core/bodies/structure";
import type { borrow } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import type { Context, Event, Outcomes } from "@program/targets/control/events";

/** [lld] Select the statement or expression by point.node, then its event by point.phase. Use the original site including any foreign module. */
export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    design();
}

/** [lld] Read the direct row or the exact waiting and closing case. Use native finally for multiple cases only when none needs explicit work or distinct delivery. A missing required case is an internal error. */
export function outcomesAt(event: Event, active: Context, cleanup: Cleanup): borrow<Outcomes, event> {
    design();
}
