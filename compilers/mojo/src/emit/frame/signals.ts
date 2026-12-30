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
import { type Event, Finish, type Outcome, Outcomes, Path, Impossible } from "@program/targets/control/events";
import { Point } from "@core/bodies/structure";

export function handled(reading: Reading, frame: mut<Frame>, event: Event, signal: Signal, how: Disposition): void {
    const row = frame.contextAt(event);
    if (signal === signalFailed && how !== impossibleSignal) {
        frame.loud += 1;
        const failed: borrow<Outcome | null> = event.at(row).failed;
        if (failed !== null && is<Path>(failed) && is<Finish>(failed.transfer.arrival)) {
            frame.raises = true;
        }
    }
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
