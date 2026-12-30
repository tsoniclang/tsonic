import { is, Error } from "@platform/core";
import { OrderedStart } from "@program/targets/control/cleanup";
import { Task, AsyncSequence, SequenceBody } from "@program/targets/control/bodies";
import { Raise } from "@program/targets/control/events";
import { PassEnd, Remember, type EndFailure } from "../../tree/statement.js";
import type { CleanupInput } from "./entries.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Departure } from "@program/targets/control/events";
import { type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Endings, Branch } from "../../tree/statement.js";
import { directFinish, depart } from "../statements/exits.js";
import { sampled } from "./entries.js";
import { writeEnd, applyChanges } from "./ends.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Entry, Ordered } from "@program/targets/control/cleanup";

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
        writeEnd(frame, page, action.work, residual, input);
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
