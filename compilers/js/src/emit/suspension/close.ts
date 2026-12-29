import { type borrow, is, type mut } from "@platform/core";
import { type List, rowAt } from "@platform/list";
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
    const outcomes: borrow<Outcomes | List<Outcomes>> = eventAt(source.body, waiting.point).outcomes;
    if (is<Outcomes>(outcomes)) {
        onExit(frame, source, outcomes.closed);
    } else {
        onExit(frame, source, rowAt(outcomes, active.context).closed);
    }
}
