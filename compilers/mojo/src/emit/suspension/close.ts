import type { Reading } from "../frame/source.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { follow } from "../statements/exits.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    const event = eventAt(reading.body, initial.point);
    const outcomes = outcomesAt(event, frame.context);
    follow(reading, frame, outcomes.closed);
}

export function closePaused(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const outer = frame.context;
    const previous = frame.outstanding;
    frame.outstanding = active.outstanding;
    frame.context = active.context;
    const event = eventAt(reading.body, wait.point);
    const edges = outcomesAt(event, active.context);
    follow(reading, frame, edges.closed);
    frame.context = outer;
    frame.outstanding = previous;
}
