import type { Reading } from "../frame/source.js";
import { rowAt, rowCount } from "@platform/list";
import { arrive } from "../statements/exits.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Pending, Context, Arrival } from "@program/targets/control/events";

export function preserve(frame: mut<Frame>, pending: Pending, context: Context): void {
    if (pending.payload !== null) {
        const value = frame.local(pending.payload);
        const saved = frame.temporary(value, !pending.mode.owned());
        frame.bind(pending.payload, saved);
    }
    frame.context = rowCount(context.waiting);
}

export function restore(reading: Reading, frame: mut<Frame>, arrival: Arrival, context: Context): void {
    const count = rowCount(context.waiting);
    if (count === 0) {
        return;
    }
    const active = rowAt(context.waiting, count - 1);
    frame.context = count - 1;
    arrive(reading, frame, arrival, active.pending, null);
}
