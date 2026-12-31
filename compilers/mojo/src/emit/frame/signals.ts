import { eventAt, outcomesAt } from "./events.js";
import { rowAt, rowCount } from "@platform/list";
import { is, type uint32, type borrow, type mut } from "@platform/core";
import type { Frame } from "./frame.js";
import type { Reading } from "./source.js";
import {
    type Signal,
    type Disposition,
    signalYes,
    signalFailed,
    signalNo,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
} from "@program/targets/control/bodies";
import {
    type Departure,
    type Event,
    Finish,
    type Outcome,
    Outcomes,
    Path,
    Impossible,
} from "@program/targets/control/events";
import { Point } from "@core/bodies/structure";

// The first stop may be a finalizer. The last stop decides whether the routine must accept a raise.
export function leavesRoutine(exit: Departure): boolean {
    const count = rowCount(exit.continuation);
    return count === 0 ? is<Finish>(exit.arrival) : is<Finish>(rowAt(exit.continuation, count - 1));
}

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

// The failure of the event. Mojo follows a possible one as a raise in the code that is being written.
export function failing(reading: Reading, frame: mut<Frame>, event: Event, how: Disposition): void {
    const failed: borrow<Outcome | null> = event.at(frame.contextAt(event)).failed;
    if (failed !== null && !is<Impossible>(failed)) {
        frame.loud += 1;
        if (is<Path>(failed) && leavesRoutine(failed.transfer)) {
            frame.raises = true;
        }
    }
    handled(reading, frame, event, signalFailed, how);
}

export function disposition(edge: Outcome): Disposition {
    if (is<Impossible>(edge)) {
        return impossibleSignal;
    }
    return is<Path>(edge) ? writtenSignal : nativeSignal;
}

export function decide(reading: Reading, frame: mut<Frame>, point: Point | null): void {
    if (point === null) {
        return;
    }
    const event = eventAt(reading.body, point);
    if (!event.reachable) {
        return;
    }
    const row = outcomesAt(event, frame.contextAt(event));
    const yes: borrow<Outcome | null> = row.yes;
    const no: borrow<Outcome | null> = row.no;
    if (yes !== null) {
        handled(reading, frame, event, signalYes, is<Impossible>(yes) ? impossibleSignal : nativeSignal);
    }
    if (no !== null) {
        handled(reading, frame, event, signalNo, is<Impossible>(no) ? impossibleSignal : nativeSignal);
    }
}
