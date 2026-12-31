import { handled, disposition } from "../frame/signals.js";
import { signalClosed } from "@program/targets/control/bodies";
import { ActiveRow, type Frame } from "../frame/frame.js";
import { is, type borrow, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import {
    Closing,
    Path,
    EntryKey,
    type Outcome,
    type Departure,
    type Suspension,
    type Resumption,
} from "@program/targets/control/events";
import { Action, StepRef, OrderedStart, NoWork, EndValue } from "@program/targets/control/cleanup";
import { passThrough } from "../cleanup/route.js";
import { follow } from "../cleanup/entries.js";
import type { Reading } from "../frame/source.js";
import { eventAt, outcomesAt } from "../frame/events.js";

export function closeUnopened(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    const event = eventAt(reading.body, initial.point);
    const outcomes = outcomesAt(event, frame.contextAt(event));
    follow(reading, frame, outcomes.closed);
    if (outcomes.closed !== null) {
        handled(reading, frame, event, signalClosed, disposition(outcomes.closed));
    }
}

export function closePaused(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const outer = frame.context;
    const previous = frame.outstanding;
    frame.outstanding = active.outstanding;
    frame.context = new ActiveRow(wait.point, active.context);
    const event = eventAt(reading.body, wait.point);
    const edges = outcomesAt(event, active.context);
    follow(reading, frame, edges.closed);
    if (edges.closed !== null) {
        handled(reading, frame, event, signalClosed, disposition(edges.closed));
    }
    frame.context = outer;
    frame.outstanding = previous;
}

export function driverClose(reading: Reading, frame: Frame, wait: Suspension, active: Resumption): boolean {
    const outstanding = active.outstanding;
    if (outstanding === null) {
        return false;
    }
    const event = eventAt(reading.body, wait.point);
    const closed: borrow<Outcome | null> = outcomesAt(event, active.context).closed;
    if (closed === null || !is<Path>(closed)) {
        return false;
    }
    const exit: borrow<Departure> = closed.transfer;
    if (!is<Closing>(exit.pending.reason) || exit.pending.payload !== null) {
        return false;
    }
    const first = reading.cleanup.first(exit.entry);
    if (!is<EntryKey>(first)) {
        return false;
    }
    let key = first;
    let child = false;
    while (true) {
        const entry = rowAt(reading.cleanup.entries, key.position);
        if (
            rowCount(entry.changes) !== 0 ||
            rowCount(entry.sample) !== 0 ||
            entry.install !== null ||
            entry.failure !== null
        ) {
            return false;
        }
        const start = entry.start;
        if (is<StepRef>(start)) {
            const step = rowAt(rowAt(reading.cleanup.generals, start.plan.position).steps, start.position);
            if (
                child ||
                !is<Action>(step) ||
                !is<EndValue>(step.work) ||
                step.success !== null ||
                rowCount(step.before) !== 0
            ) {
                return false;
            }
            const root = step.work.value.root;
            if (
                !is<BindingRef>(root) ||
                root.position !== outstanding.position ||
                rowCount(step.work.value.path) !== 0
            ) {
                return false;
            }
            const failure: borrow<Departure | null> = step.failure;
            if (failure !== null && !passThrough(reading, frame, failure)) {
                return false;
            }
            child = true;
        } else if (is<OrderedStart>(start)) {
            const scope = entry.scope;
            const terminal = frame.terminal;
            if (!child || scope === null || terminal === null || scope.position !== terminal.position) {
                return false;
            }
        } else if (!is<NoWork>(start)) {
            return false;
        }
        const next = entry.success;
        if (!is<EntryKey>(next)) {
            return child;
        }
        key = next;
    }
}
