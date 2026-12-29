import { Error, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { type Resumption, type Suspension } from "@program/targets/control/events";
import { complete } from "../cleanup/entries.js";
import { eventAt, eventIndex } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function activeCase(frame: Frame, source: Source, waiting: Suspension): uint32 {
    const event = eventAt(source.body, waiting.point);
    const selected = eventIndex(event, frame, source);
    for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
        if (rowAt(waiting.cases, i).context === selected) {
            return i;
        }
    }
    throw new Error("Missing selected suspension case");
}

export function suspend(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    complete(frame, source, waiting.pending);
}

export function resume(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    complete(frame, source, waiting.resume);
}
