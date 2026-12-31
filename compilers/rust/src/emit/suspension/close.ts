import { written } from "../frame/events.js";
import { signalClosed } from "@program/targets/control/bodies";
import type { EntryKey } from "@program/targets/control/events";
import { type Point, BindingRef } from "@core/bodies/structure";
import { type Departure, Closing, Finish } from "@program/targets/control/events";
import {
    StepRef,
    Action,
    EndValue,
    type Work,
    type End,
    Arrive,
    OrderedStart,
    Ordered,
    type GeneralRef,
} from "@program/targets/control/cleanup";
import { End as EndCall, CloseResult } from "../../tree/statement.js";
import { location } from "../expressions/places.js";
import { directFinish } from "../cleanup/route.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Outcome } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { is, type uint32 } from "@platform/core";
import { Path } from "@program/targets/control/events";
import { Offer } from "../../tree/statement.js";
import { contextIndex, eventAt, deliveryAt } from "../frame/events.js";
import { splitSignal } from "../cleanup/entries.js";
import { depart } from "../cleanup/entries.js";
import { lastEnd } from "../cleanup/route.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, page: Source, initial: Suspension): void {
    for (let i: uint32 = 0; i < rowCount(initial.cases); i += 1) {
        const active = rowAt(initial.cases, i);
        if (active.context === contextIndex(page.body, eventAt(page.body, initial.point), frame.context)) {
            frame.begin();
            closePaused(frame, page, initial, active);
            const closed = frame.end();
            frame.statement(new Offer(null, 0, closed));
            return;
        }
    }
}

export function closePoint(page: Source, wait: Suspension, active: Resumption): Point {
    const pending = eventAt(page.body, wait.pending);
    return deliveryAt(page.body, pending, wait, active).closed === null ? wait.point : wait.pending;
}

export function closePaused(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): void {
    const event = eventAt(page.body, closePoint(page, wait, active));
    const outcome: borrow<Outcome | null> = deliveryAt(page.body, event, wait, active).closed;
    if (outcome !== null && splitSignal(frame, page, event, signalClosed, wait)) {
        return;
    }
    written(frame, page, event, signalClosed, outcome);
    if (is<Path>(outcome)) {
        if (!forwardClose(frame, page, outcome.transfer, active)) {
            depart(frame, page, outcome.transfer, null, active.outstanding);
        }
    }
}

export function childSuffix(page: Source, transfer: Departure, active: Resumption): EntryKey | Arrive | null {
    const child = active.outstanding;
    if (
        child === null ||
        !is<Closing>(transfer.pending.reason) ||
        transfer.pending.payload !== null ||
        !is<Finish>(transfer.arrival) ||
        rowCount(transfer.continuation) !== 0
    ) {
        return null;
    }
    const effective = page.cleanup.first(transfer.entry);
    if (is<Arrive>(effective)) {
        return null;
    }
    const first = rowAt(page.cleanup.entries, effective.position);
    const start = first.start;
    if (
        !is<StepRef>(start) ||
        rowCount(first.changes) !== 0 ||
        rowCount(first.sample) !== 0 ||
        first.install !== null
    ) {
        return null;
    }
    const action = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
    if (!is<Action>(action) || action.success !== null || rowCount(action.before) !== 0) {
        return null;
    }
    const end: borrow<Work> = action.work;
    if (!is<EndValue>(end) || rowCount(end.value.path) !== 0) {
        return null;
    }
    const root = end.value.root;
    if (!is<BindingRef>(root) || root.position !== child.position || root.owner.serial !== child.owner.serial) {
        return null;
    }
    const failure: borrow<Departure | null> = action.failure;
    if (failure !== null && !reportsClose(page, failure)) {
        return null;
    }
    const next = first.success;
    // An error path that skips the remaining work must keep its own route.
    return failure === null || is<Arrive>(next) ? next : null;
}

// The closed child has already been consumed by the await.
function forwardClose(frame: mut<Frame>, page: Source, transfer: Departure, active: Resumption): boolean {
    const first = childSuffix(page, transfer, active);
    if (first === null) {
        return false;
    }
    if (is<Arrive>(first)) {
        frame.statement(new CloseResult(null, false));
        return true;
    }
    const entry = rowAt(page.cleanup.entries, first.position);
    const start = entry.start;
    const scope = entry.scope;
    if (scope === null || !lastEnd(page, scope, first, true) || !is<OrderedStart>(start)) {
        return false;
    }
    const region = rowAt(page.cleanup.regions, scope.position);
    if (region === null) {
        return false;
    }
    const order: borrow<Ordered | GeneralRef> = region.form;
    if (!is<Ordered>(order) || start.index + 1 !== rowCount(order.ends)) {
        return false;
    }
    const last = rowAt(order.ends, start.index);
    const work: borrow<End> = last.work;
    if (!is<EndValue>(work)) {
        return false;
    }
    frame.statement(new EndCall(null, null, false));
    const value = location(frame, page, work.value);
    frame.statement(new CloseResult(value, page.layout.releaseExecutor(work.type) !== null));
    return true;
}

function reportsClose(page: Source, departure: Departure): boolean {
    return (
        is<Closing>(departure.pending.reason) &&
        departure.pending.payload !== null &&
        rowCount(departure.continuation) === 0 &&
        directFinish(page, departure)
    );
}
