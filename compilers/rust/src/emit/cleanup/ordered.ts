import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Departure } from "@program/targets/control/events";
import { type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Endings, Branch } from "../../tree/statement.js";
import { depart } from "../statements/exits.js";
import { sampled } from "./entries.js";
import { writeEnd, applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Entry, Ordered, OrderedStart } from "@program/targets/control/cleanup";

export function writeOrdered(frame: mut<Frame>, page: Source, entry: Entry, order: Ordered, start: OrderedStart): void {
    const failure: borrow<Departure | null> = entry.onFailure;
    const before = frame.selectedFailure;
    const remember = frame.rememberFailure;
    frame.begin();
    const empty = frame.end();
    const combined = failure !== null && start.index + 1 < rowCount(order.ends);
    let failed = empty;
    if (failure !== null) {
        frame.begin();
        depart(frame, page, failure);
        failed = frame.end();
    }
    if (combined) frame.begin();
    for (let i: uint32 = start.index; i < rowCount(order.ends); i += 1) {
        const action = rowAt(order.ends, i);
        const guard = action.condition;
        const test = guard === null ? null : sampled(frame, guard);
        if (test !== null) frame.begin();
        applyChanges(frame, action.before);
        frame.selectedFailure = action.fails ? (combined ? empty : failed) : null;
        frame.rememberFailure = combined && action.fails;
        writeEnd(frame, page, action.work, action.site);
        if (test !== null) {
            const yes = frame.end();
            frame.statement(new Branch(test, yes, empty));
        }
    }
    frame.selectedFailure = before;
    frame.rememberFailure = remember;
    if (combined) {
        const ends = frame.end();
        frame.statement(new Endings(ends, failed));
    }
}
