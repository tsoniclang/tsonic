import type { Cleanup } from "@program/targets/control/cleanup";
import { rowAt, rowCount } from "@platform/list";
import { StatementRef, type Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import { type Context, type Event, Outcomes } from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function outcomesAt(event: Event, active: Context, cleanup: Cleanup): borrow<Outcomes, event> {
    if (is<Outcomes>(event.outcomes)) {
        return event.at(0);
    }
    const groups = cleanup.nativeGroups(event);
    if (rowCount(groups) === 1) {
        return event.at(rowAt(groups, 0).representative);
    }
    return event.at(event.index(active));
}

export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    return event.at(index);
}
