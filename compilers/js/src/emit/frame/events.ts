import type { Uint32Vector } from "@base/identity/uint32-vector";
import {
    type Work,
    OrderedStart,
    Action,
    Install,
    StepRef,
    type Cleanup,
    NoWork,
} from "@program/targets/control/cleanup";
import { type Departure, EntryKey, type Outcome, Path } from "@program/targets/control/events";
import { Point, StatementRef } from "@core/bodies/structure";
import { Error, type borrow, is, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import {
    type Event,
    FinalizeAt,
    Outcomes,
    type ItemDelivery,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { Sequence, type StatementKind } from "@core/bodies/statements";
import type { Frame } from "./frame.js";
import type { Source } from "./source.js";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function samePoint(left: Point, right: Point): boolean {
    const a = left.node;
    const b = right.node;
    if (left.phase !== right.phase) {
        return false;
    }
    if (is<StatementRef>(a)) {
        return is<StatementRef>(b) && a.owner.serial === b.owner.serial && a.position === b.position;
    }
    return !is<StatementRef>(b) && a.owner.serial === b.owner.serial && a.position === b.position;
}

export function finalizerEntry(body: SelectedBody, id: StatementRef): borrow<Event, body> {
    const kind: borrow<StatementKind<Use, Suspension, ItemDelivery>> = body.statement(id).kind;
    if (!is<Sequence>(kind)) {
        throw new Error("Expected a selected finalizer sequence");
    }
    return eventAt(body, kind.enter);
}

export function contexts(event: Event): uint32 {
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    return is<Outcomes>(rows) ? 1 : rowCount(rows);
}

export function dispatch(source: Source, departure: Departure): FinalizeAt | null {
    const to = departure.arrival;
    if (is<FinalizeAt>(to) && contexts(finalizerEntry(source.body, to.body)) > 1) {
        return to;
    }
    return null;
}

export function eventIndex(event: Event, frame: Frame, source: Source): uint32 {
    if (is<Outcomes>(event.outcomes)) {
        return 0;
    }
    const active = frame.active;
    if (active === null) {
        return event.index(frame.initial);
    }
    const entered = finalizerEntry(source.body, active.body);
    if (samePoint(event.point, entered.point)) {
        return active.context;
    }
    return event.index(entered.at(active.context).context);
}

export function outcomesAt(event: Event, frame: Frame, source: Source): borrow<Outcomes, event> {
    return event.at(eventIndex(event, frame, source));
}

export function silent(source: Source, signal: Outcome | null, limits: Uint32Vector | null): boolean {
    return !is<Path>(signal) || silentTransfer(source, signal.transfer, limits);
}

export function silentTransfer(source: Source, departure: Departure, limits: Uint32Vector | null): boolean {
    if (dispatch(source, departure) !== null) {
        return false;
    }
    const first = source.cleanup.first(departure.entry);
    return !is<EntryKey>(first) || silentChain(source.cleanup, first, limits);
}

export function silentChain(cleanup: Cleanup, key: EntryKey, limits: Uint32Vector | null): boolean {
    let id = key;
    while (true) {
        const entry = rowAt(cleanup.entries, id.position);
        if (rowCount(entry.changes) !== 0 || rowCount(entry.sample) !== 0) {
            return false;
        }
        const start = entry.start;
        if (!is<NoWork>(start)) {
            const scope = entry.scope;
            if (
                scope === null ||
                limits === null ||
                !is<OrderedStart>(start) ||
                limits.at(scope.position) !== start.index
            ) {
                return false;
            }
        }
        const next = entry.success;
        if (!is<EntryKey>(next)) {
            return true;
        }
        id = next;
    }
}

export function directInstall(cleanup: Cleanup, key: EntryKey): boolean {
    const first = cleanup.first(key);
    if (!is<EntryKey>(first)) {
        return false;
    }
    const entry = rowAt(cleanup.entries, first.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0 ||
        is<EntryKey>(entry.success) ||
        entry.onFailure !== null
    ) {
        return false;
    }
    return soleInstall(cleanup, start, key);
}

export function soleInstall(cleanup: Cleanup, start: StepRef, expected: EntryKey): boolean {
    const plan = rowAt(cleanup.generals, start.plan.position);
    const step = rowAt(plan.steps, start.position);
    if (!is<Action>(step) || rowCount(step.before) !== 0 || step.success !== null || step.failure !== null) {
        return false;
    }
    const work: borrow<Work> = step.work;
    return (
        is<Install>(work) &&
        work.entry.owner.serial === expected.owner.serial &&
        work.entry.position === expected.position
    );
}
