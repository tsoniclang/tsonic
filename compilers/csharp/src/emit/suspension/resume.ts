import type { Source } from "../frame/source.js";
import {
    type Routine,
    type Execution,
    ReadyTask,
    Direct,
    AsyncTask,
    GatedBody,
    IteratorBody,
} from "../../tree/routine.js";
import { Task, SequenceBody, AsyncSequence, signalCompleted } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import type { Frame } from "../frame/frame.js";
import type { Suspension } from "@program/targets/control/events";
import { Await, Syntax } from "../../tree/expression.js";
import { protectedValue, finishValue } from "../expressions/calls.js";
import { eventAt, nativeAt } from "../frame/events.js";
import { completedAt } from "../cleanup/entries.js";
import { Request } from "@core/bodies/structure";

export function execution(source: Source, routine: Routine): Execution {
    const form = source.body.form;
    if (is<Task>(form)) {
        for (const value of routine.expressions) {
            if (is<Await>(value)) {
                return new AsyncTask();
            }
        }
        return new ReadyTask();
    }
    if (!is<SequenceBody | AsyncSequence>(form)) {
        return new Direct();
    }
    const asyncRequest = is<AsyncSequence>(form);
    if (routine.gated) {
        return new GatedBody(asyncRequest);
    }
    return new IteratorBody(asyncRequest);
}

export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, job: boolean): uint32 {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.offer !== null || active.outstanding !== null) {
            frame.routine.gated = true;
        }
    }
    // Only shared can prove that the child completed before this wait.
    const awaited =
        job && wait.immediate !== null
            ? frame.add(new Syntax(["(", ").ReadReady()"], [value]))
            : frame.add(new Await(value, job));
    const result = protectedValue(frame, source, wait, awaited, "");
    return resume(frame, source, wait, result);
}

export function resume(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
    const point = eventAt(source.body, wait.point);
    if (!completedAt(source, wait.point)) {
        // A task without a result never completes, so nothing is written behind the wait.
        nativeAt(frame, source, point, signalCompleted);
    }
    const result = is<Request>(point.phase) ? value : finishValue(frame, source, wait.point, value, "");
    return finishValue(frame, source, wait.resume, result, "");
}
