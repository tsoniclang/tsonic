import { passThrough, onFailure } from "../statements/exits.js";
import type { Reading } from "../frame/source.js";
import type { Departure } from "@program/targets/control/events";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { If, Protect } from "../../tree/statement.js";
import { applyChanges, writeEnd, guard } from "./ends.js";
import type { Frame } from "../frame/frame.js";
import type { Entry, Ordered, OrderedStart } from "@program/targets/control/cleanup";

export function writeOrdered(
    reading: Reading,
    frame: mut<Frame>,
    entry: Entry,
    order: Ordered,
    start: OrderedStart,
): void {
    const failure: borrow<Departure | null> = entry.onFailure;
    if (failure !== null && !passThrough(reading, failure)) {
        frame.begin();
    }
    suffix(reading, frame, order, start.index);
    if (failure !== null && !passThrough(reading, failure)) {
        const body = frame.end();
        const handler = onFailure(reading, frame, failure);
        frame.statement(new Protect(body, handler, null));
    }
}

function suffix(reading: Reading, frame: mut<Frame>, order: Ordered, start: uint32): void {
    for (let i = start; i < rowCount(order.ends); i += 1) {
        const end = rowAt(order.ends, i);
        const protect = end.fails && i + 1 < rowCount(order.ends);
        if (protect) {
            frame.begin();
        }
        const flag = end.condition;
        if (flag !== null) {
            frame.begin();
        }
        applyChanges(frame, end.before);
        writeEnd(reading, frame, end.work, end.site);
        if (flag !== null) {
            const body = frame.end();
            const condition = guard(frame, flag);
            frame.statement(new If(condition, body, null));
        }
        if (protect) {
            const body = frame.end();
            frame.begin();
            suffix(reading, frame, order, i + 1);
            const rest = frame.end();
            frame.statement(new Protect(body, null, rest));
            return;
        }
    }
}
