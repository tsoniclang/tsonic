import { type List, rowAt } from "@platform/list";
import { StatementRef, type Point } from "@core/bodies/structure";
import { is, type borrow, type uint32 } from "@platform/core";
import type { SelectedBody } from "@program/targets/control/bodies";
import { type Event, Outcomes } from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function outcomesAt(event: Event, context: uint32): borrow<Outcomes, event> {
    const answers: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(answers)) {
        return answers;
    }
    return rowAt(answers, context);
}
