import { Error, is, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Outcomes, type Resumption, type Suspension } from "@program/targets/control/events";
import { applyChanges } from "../cleanup/ends.js";
import { onExit } from "../cleanup/entries.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function activeCase(frame: Frame, source: Source, waiting: Suspension): uint32 {
    const event = eventAt(source.body, waiting.point);
    const rows = event.outcomes;
    const selected = outcomesAt(event, frame.context);
    for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
        const active = rowAt(waiting.cases, i);
        if (is<Outcomes>(rows) ? active.context === 0 : rowAt(rows, active.context) === selected) {
            return i;
        }
    }
    throw new Error("Missing selected suspension case");
}

export function suspend(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    const pending = eventAt(source.body, waiting.pending);
    if (pending.reachable) {
        applyChanges(frame, pending.changes);
    }
}

export function resume(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    const point = eventAt(source.body, waiting.resume);
    if (point.reachable) {
        applyChanges(frame, point.changes);
        const outcomes = outcomesAt(point, frame.context);
        onExit(frame, source, outcomes.completed);
    }
}
