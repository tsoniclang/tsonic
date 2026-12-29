import { type mut } from "@platform/core";
import { rowAt } from "@platform/list";
import { type Resumption, type Suspension } from "@program/targets/control/events";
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
    const event = eventAt(source.body, waiting.point);
    onExit(frame, source, event.at(active.context).closed);
}
