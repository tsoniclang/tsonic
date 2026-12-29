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

import type { Source } from "./source.js";
import type { Frame } from "./frame.js";
import type { List } from "@platform/list";
import { rowCount } from "@platform/list";
import { type mut } from "@platform/core";
import { Point as Destination, Test } from "@core/bodies/structure";
import { type Outcome, Impossible, Path } from "@program/targets/control/events";
import { Arrive, NativeGroup } from "@program/targets/control/cleanup";
import {
    type Signal,
    type Disposition,
    signalCompleted,
    signalReplacement,
    signalYes,
    signalNo,
    signalLeft,
    impossibleSignal,
    nativeSignal,
    writtenSignal,
} from "@program/targets/control/bodies";

export function handled(frame: mut<Frame>, page: Source, event: Event, signal: Signal, how: Disposition): void {
    const index = contextIndex(page.body, event, frame.context);
    if (is<Outcomes>(event.outcomes)) {
        frame.emission.handle(event, index, signal, how);
        return;
    }
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
            if (rowAt(group.indices, j) === index) {
                frame.emission.handle(event, group, signal, how);
                return;
            }
        }
    }
    throw new Error("Missing Rust emission group");
}

export function written(frame: mut<Frame>, page: Source, event: Event, signal: Signal, outcome: Outcome | null): void {
    if (outcome !== null) {
        const how = is<Impossible>(outcome) ? impossibleSignal : is<Path>(outcome) ? writtenSignal : nativeSignal;
        handled(frame, page, event, signal, how);
    }
}

function nativeEdge(frame: mut<Frame>, page: Source, event: Event, signal: Signal, row: uint32 | NativeGroup): void {
    const answer = event.at(is<NativeGroup>(row) ? row.representative : row);
    const outcome: borrow<Outcome | null> = signal.outcome(answer);
    if (outcome === null) {
        return;
    }
    if (
        is<Path>(outcome) &&
        (!is<Destination>(outcome.transfer.arrival) ||
            rowCount(outcome.transfer.continuation) !== 0 ||
            !is<Arrive>(page.cleanup.first(outcome.transfer.entry)))
    ) {
        return;
    }
    frame.emission.handle(event, row, signal, is<Impossible>(outcome) ? impossibleSignal : nativeSignal);
}

// The native expression or statement now exists. Its local continuations
// cannot cover an explicit cleanup or one of the separate failure signals.
export function nativeFlow(frame: mut<Frame>, page: Source, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (!event.reachable || event.resumesWaiting) {
            continue;
        }
        if (is<Outcomes>(event.outcomes)) {
            nativeEdge(frame, page, event, signalCompleted, 0);
            if (is<Test>(event.phase)) {
                nativeEdge(frame, page, event, signalYes, 0);
                nativeEdge(frame, page, event, signalNo, 0);
            }
            continue;
        }
        const groups = page.cleanup.nativeGroups(event);
        for (let j: uint32 = 0; j < rowCount(groups); j += 1) {
            const group = rowAt(groups, j);
            nativeEdge(frame, page, event, signalCompleted, group);
            if (is<Test>(event.phase)) {
                nativeEdge(frame, page, event, signalYes, group);
                nativeEdge(frame, page, event, signalNo, group);
            }
        }
    }
}

export function writtenExit(frame: mut<Frame>, page: Source, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        if (event.reachable) {
            const answers = outcomesAt(page.body, event, frame.context);
            written(frame, page, event, signalLeft, answers.left);
        }
    }
}

export function nativeReplacement(frame: mut<Frame>, page: Source, event: Event): boolean {
    if (is<Outcomes>(event.outcomes)) {
        const first = event.outcomes.replacement;
        if (first === null || !is<Arrive>(page.cleanup.first(first))) {
            return false;
        }
        frame.emission.handle(event, 0, signalReplacement, nativeSignal);
        return true;
    }
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const key = event.at(group.representative).replacement;
        if (key === null || !is<Arrive>(page.cleanup.first(key))) {
            return false;
        }
    }
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        frame.emission.handle(event, rowAt(groups, i), signalReplacement, nativeSignal);
    }
    return true;
}
