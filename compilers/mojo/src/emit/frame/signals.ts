import { type List, rowAt, rowCount } from "@platform/list";
import { is, type uint32, type borrow, type mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Reading } from "./source.js";
import {
    type Signal,
    type Disposition,
    signalCompleted,
    signalYes,
    signalNo,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
} from "@program/targets/control/bodies";
import {
    type Event,
    type Outcome,
    Outcomes,
    ContinueHere,
    Path,
    Impossible,
    EntryKey,
} from "@program/targets/control/events";
import { Point, Test } from "@core/bodies/structure";

export function handled(reading: Reading, frame: mut<Frame>, event: Event, signal: Signal, how: Disposition): void {
    const row = frame.contextAt(event);
    if (is<Outcomes>(event.outcomes) || (frame.context !== null && rowCount(frame.nativeRoutes) === 0)) {
        frame.emission.handle(event, row, signal, how);
        return;
    }
    const groups = reading.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        if (group.representative === row) {
            frame.emission.handle(event, group, signal, how);
            return;
        }
    }
    frame.emission.handle(event, row, signal, how);
}

export function disposition(edge: Outcome): Disposition {
    if (is<Impossible>(edge)) {
        return impossibleSignal;
    }
    return is<Path>(edge) ? writtenSignal : nativeSignal;
}

// Native syntax performs local sequencing and branching. The projected
// entry must be empty. Everything else belongs to its explicit operation.
export function inlinePhases(reading: Reading, frame: mut<Frame>, events: List<Event>): void {
    for (let i: uint32 = 0; i < rowCount(events); i += 1) {
        const event = rowAt(events, i);
        const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
        const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
        for (let j: uint32 = 0; j < count; j += 1) {
            const row = event.at(j);
            const done: borrow<Outcome | null> = row.completed;
            if (done !== null && local(reading, done)) {
                frame.emission.handle(
                    event,
                    j,
                    signalCompleted,
                    is<Impossible>(done) ? impossibleSignal : nativeSignal,
                );
            }
            if (!is<Test>(event.phase)) {
                continue;
            }
            const yes: borrow<Outcome | null> = row.yes;
            const no: borrow<Outcome | null> = row.no;
            if (yes !== null && local(reading, yes)) {
                frame.emission.handle(event, j, signalYes, is<Impossible>(yes) ? impossibleSignal : nativeSignal);
            }
            if (no !== null && local(reading, no)) {
                frame.emission.handle(event, j, signalNo, is<Impossible>(no) ? impossibleSignal : nativeSignal);
            }
        }
    }
}

function local(reading: Reading, edge: Outcome): boolean {
    if (is<ContinueHere>(edge) || is<Impossible>(edge)) {
        return true;
    }
    if (!is<Path>(edge) || !is<Point>(edge.transfer.arrival)) {
        return false;
    }
    return !is<EntryKey>(reading.cleanup.first(edge.transfer.entry));
}
