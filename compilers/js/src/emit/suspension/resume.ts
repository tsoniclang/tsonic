import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import { Outcomes, type Resumption, type Suspension } from "@program/targets/control/events";
import { complete } from "../cleanup/entries.js";
import { eventAt, matches } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function activeCase(frame: Frame, source: Source, waiting: Suspension): uint32 {
    const event = eventAt(source.body, waiting.point);
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
        const active = rowAt(waiting.cases, i);
        if (is<Outcomes>(rows) ? active.context === 0 : matches(rowAt(rows, active.context).context, frame.context)) {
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
