import { Error, type borrow, is, type mut, type uint32 } from "@platform/core";
import { type Entry, type Ordered, OrderedStart } from "@program/targets/control/cleanup";
import { AsyncSequence, SequenceBody, Task } from "@program/targets/control/bodies";
import { type Departure, Raise } from "@program/targets/control/events";
import { Branch, type EndFailure, Endings, PassEnd, Remember } from "../../tree/statement.js";
import { type CleanupInput, sampled } from "./entries.js";
import type { Source } from "../frame/source.js";
import { rowAt, rowCount } from "@platform/list";
import { depart, directFinish } from "../statements/exits.js";
import { applyChanges, writeEnd } from "./ends.js";
import type { Frame } from "../frame/frame.js";

export function writeOrdered(frame: mut<Frame>, page: Source, entry: Entry, order: Ordered, input: CleanupInput): void {
    const failure: borrow<Departure | null> = entry.onFailure;
    const start = entry.start;
    if (!is<OrderedStart>(start)) {
        throw new Error("Expected ordered Rust end");
    }
    frame.begin();
    const empty = frame.end();
    const combined = failure !== null && start.index + 1 < rowCount(order.ends);
    let failed: EndFailure = null;
    let finalFailure = empty;
    if (
        !combined &&
        failure !== null &&
        is<Raise>(failure.pending.reason) &&
        !is<Task | AsyncSequence | SequenceBody>(page.body.form) &&
        directFinish(page, failure)
    ) {
        failed = new PassEnd();
    } else if (failure !== null) {
        frame.begin();
        depart(frame, page, failure, null, input);
        finalFailure = frame.end();
        failed = finalFailure;
    }
    if (combined) {
        frame.begin();
    }
    for (let i: uint32 = start.index; i < rowCount(order.ends); i += 1) {
        const action = rowAt(order.ends, i);
        const guard = action.condition;
        const test = guard === null ? null : sampled(frame, guard);
        if (test !== null) {
            frame.begin();
        }
        applyChanges(frame, action.before);
        const residual: EndFailure = action.fails ? (combined ? new Remember() : failed) : null;
        writeEnd(frame, page, action.work, residual, input, null);
        if (test !== null) {
            const yes = frame.end();
            frame.statement(new Branch(test, yes, empty));
        }
    }
    if (combined) {
        const ends = frame.end();
        frame.statement(new Endings(ends, finalFailure));
    }
}
