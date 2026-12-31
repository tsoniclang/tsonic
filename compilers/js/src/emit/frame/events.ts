import { CatchAt, Finish, Raise } from "@program/targets/control/events";
import type { Uint32Vector } from "@base/identity/uint32-vector";
import {
    type Work,
    OrderedStart,
    Action,
    Install,
    StepRef,
    type Cleanup,
    type Entry,
    NoWork,
} from "@program/targets/control/cleanup";
import { type Arrival, type Departure, EntryKey, type Guard } from "@program/targets/control/events";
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

// A limit for a scope whose one end the native loop writes, with every flag of it.
export const loopLimit: uint32 = 0xffff_fffe;

export function loopEnds(limits: Uint32Vector, guard: Guard): boolean {
    return limits.at(guard.scope.position) === loopLimit;
}

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function bypassesCatch(frame: Frame, departure: Departure): boolean {
    const count = frame.handlers.count();
    if (count === 0 || !is<Raise>(departure.pending.reason)) {
        return false;
    }
    return retainedHandlers(frame, departure.arrival) < count;
}

export function retainedHandlers(frame: Frame, arrival: Arrival): uint32 {
    if (is<Finish>(arrival)) {
        return 0;
    }
    if (is<FinalizeAt>(arrival)) {
        const depth = frame.finalizerDepth.lookup(arrival.body.position, 0);
        if (depth === null) {
            throw new Error("Finalizer outside its native protected statement");
        }
        return depth;
    }
    if (is<CatchAt>(arrival)) {
        for (let i = frame.handlers.count(); i > 0; i -= 1) {
            if (frame.handlers.at(i - 1) === arrival.handler.position) {
                return i;
            }
        }
        return 0;
    }
    return frame.handlers.count();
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

export function dispatch(frame: Frame | null, arrival: Arrival): FinalizeAt | null {
    if (is<FinalizeAt>(arrival) && (frame === null || frame.selectors.lookup(arrival.body.position, 0) !== null)) {
        return arrival;
    }
    return null;
}

export function silentTransfer(source: Source, departure: Departure, frame: Frame | null): boolean {
    if (dispatch(frame, departure.arrival) !== null || (frame !== null && bypassesCatch(frame, departure))) {
        return false;
    }
    const first = source.cleanup.first(departure.entry);
    if (!is<EntryKey>(first)) {
        return true;
    }
    if (frame === null) {
        return silentChain(source.cleanup, first, null);
    }
    return silentChain(source.cleanup, first, frame.limits);
}

function flagged(entry: Entry, limits: Uint32Vector | null): boolean {
    for (let i: uint32 = 0; i < rowCount(entry.changes); i += 1) {
        if (limits === null || !loopEnds(limits, rowAt(entry.changes, i).guard)) {
            return true;
        }
    }
    for (let i: uint32 = 0; i < rowCount(entry.sample); i += 1) {
        if (limits === null || !loopEnds(limits, rowAt(entry.sample, i))) {
            return true;
        }
    }
    return false;
}

export function silentChain(cleanup: Cleanup, key: EntryKey, limits: Uint32Vector | null): boolean {
    let id = key;
    while (true) {
        const entry = rowAt(cleanup.entries, id.position);
        if (flagged(entry, limits)) {
            return false;
        }
        const start = entry.start;
        if (!is<NoWork>(start)) {
            const scope = entry.scope;
            if (
                scope === null ||
                limits === null ||
                !is<OrderedStart>(start) ||
                (limits.at(scope.position) !== start.index && limits.at(scope.position) !== loopLimit)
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
