import { Error, is, type borrow, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { samePoint, StatementRef, type Point } from "@core/bodies/structure";
import { Sequence, type StatementKind } from "@core/bodies/statements";
import type { SelectedBody } from "@program/targets/control/bodies";
import {
    type Event,
    type FinalizeAt,
    type ItemDelivery,
    Outcomes,
    type Resumption,
    type Suspension,
    type Use,
} from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function contextIndex(body: SelectedBody, event: Event, active: FinalizeAt | null): uint32 {
    if (active === null && is<Outcomes>(event.outcomes)) {
        return 0;
    }
    const id = active === null ? body.root : active.body;
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(id).kind;
    if (!is<Sequence>(node)) {
        throw new Error("Expected a selected sequence entry");
    }
    const entry: uint32 = active === null ? 0 : active.context;
    if (samePoint(event.point, node.enter)) {
        return entry;
    }
    return event.index(eventAt(body, node.enter).at(entry).context);
}

export function outcomesAt(body: SelectedBody, event: Event, active: FinalizeAt | null): borrow<Outcomes, event> {
    return event.at(contextIndex(body, event, active));
}

export function deliveryAt(
    body: SelectedBody,
    event: Event,
    wait: Suspension,
    active: Resumption,
): borrow<Outcomes, event> {
    if (samePoint(event.point, wait.point)) {
        return event.at(active.context);
    }
    return event.at(event.index(eventAt(body, wait.point).at(active.context).context));
}
