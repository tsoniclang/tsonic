import { signalCompleted } from "@program/targets/control/bodies";
import { Error, is, type borrow, type uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import { samePoint, StatementRef, type Point } from "@core/bodies/structure";
import { Sequence, ReturnValue, type StatementKind } from "@core/bodies/statements";
import { ConstructorBody, type SelectedBody } from "@program/targets/control/bodies";
import {
    ReturnResult,
    type Pending,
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
import { rowCount } from "@platform/list";
import { type mut } from "@platform/core";
import { Point as Destination, Test } from "@core/bodies/structure";
import { type Outcome, Impossible, Path } from "@program/targets/control/events";
import { Arrive, NativeGroup } from "@program/targets/control/cleanup";
import {
    type Signal,
    type Disposition,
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

export function testEdges(frame: mut<Frame>, page: Source, at: Point | null): void {
    if (at === null) {
        return;
    }
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return;
    }
    if (!is<Test>(event.phase)) {
        throw new Error("Expected a selected test");
    }
    if (is<Outcomes>(event.outcomes)) {
        nativeEdge(frame, page, event, signalYes, 0);
        nativeEdge(frame, page, event, signalNo, 0);
        return;
    }
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        nativeEdge(frame, page, event, signalYes, group);
        nativeEdge(frame, page, event, signalNo, group);
    }
}

export function writtenExit(frame: mut<Frame>, page: Source, at: Point): void {
    const event = eventAt(page.body, at);
    if (event.reachable) {
        const answers = outcomesAt(page.body, event, frame.context);
        written(frame, page, event, signalLeft, answers.left);
    }
}

export function writtenReturn(frame: mut<Frame>, page: Source, id: StatementRef): void {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<ReturnValue<Use>>(node)) {
        throw new Error("Expected a fused Rust return");
    }
    const install = node.install;
    if (install !== null) {
        const event = eventAt(page.body, install);
        if (event.reachable) {
            const answers = outcomesAt(page.body, event, frame.context);
            written(frame, page, event, signalCompleted, answers.completed);
        }
    }
    writtenExit(frame, page, node.leave);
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

export function returningReceiver(body: SelectedBody, pending: Pending): boolean {
    const form = body.form;
    const payload = pending.payload;
    return (
        is<ConstructorBody>(form) &&
        is<ReturnResult>(pending.reason) &&
        payload !== null &&
        payload.position === form.receiver.position
    );
}
