import { eventAt,outcomesAt } from "../frame/events.js";
import { follow } from "../statements/exits.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, initial: Suspension): void {
    const event=eventAt(frame.body,initial.point);
const outcomes=outcomesAt(event,frame.context);
follow(frame,outcomes.closed);
}

export function closePaused(frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const outer=frame.context;
frame.context=active.context;
const event=eventAt(frame.body,wait.point);
const edges=outcomesAt(event,active.context);
follow(frame,edges.closed);
frame.context=outer;
}
