import { is, type mut } from "@platform/core";
import { rowAt } from "@platform/list";
import { Outcomes, type Resumption, type Suspension } from "@program/targets/control/events";
import { onExit } from "../cleanup/entries.js";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { activeCase } from "./resume.js";

export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    const position = activeCase(frame, source, initial);
    closePaused(frame, source, initial, rowAt(initial.cases, position));
}

export function closePaused(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    const outcomes = eventAt(source.body, waiting.point).outcomes;
    const current = is<Outcomes>(outcomes) ? outcomes : rowAt(outcomes, active.context);
    onExit(frame, source, current.closed);
}
