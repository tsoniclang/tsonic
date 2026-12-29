import { Request } from "@core/bodies/structure";
import { finishValue } from "../expressions/places.js";
import type { Storage } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { ReadyTask, AsyncTask, Direct, IteratorBody, GatedBody } from "../../tree/routine.js";
import { protectedValue } from "../expressions/calls.js";
import { Await } from "../../tree/expression.js";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Execution, Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import type { Suspension } from "@program/targets/control/events";

export function execution(source: Source, routine: Routine): Execution {
    const form = source.body.form;
    if (is<Task>(form) && !source.body.canSuspend) {
        return new ReadyTask();
    }
    const sequence = is<SequenceBody>(form) || is<AsyncSequence>(form);
    if (!sequence && !is<Task>(form)) {
        return new Direct();
    }
    let fields: uint32[] = [];
    for (const home of routine.inputs) {
        const storage: borrow<Storage> = rowAt(source.body.bindings, home).storage;
        if (storage.suspended && storage.addressRequired && !routine.variables[home].mode.isEmpty()) {
            fields.push(home);
        }
    }
    if (!sequence) {
        return new AsyncTask(move(fields));
    }
    const asyncRequest = is<AsyncSequence>(form);
    if (routine.gated) {
        return new GatedBody(asyncRequest, routine.unopened ?? 0, move(fields));
    }
    return new IteratorBody(asyncRequest, asyncRequest && source.body.canSuspend, routine.unopened);
}

export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, job: boolean): uint32 {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.offer !== null || active.outstanding !== null) {
            frame.routine.gated = true;
        }
    }
    const awaited = frame.add(new Await(value, job));
    const result = protectedValue(frame, source, eventAt(source.body, wait.point), awaited, "");
    return resume(frame, source, wait, result);
}

export function resume(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
    const point = eventAt(source.body, wait.point);
    const result = is<Request>(point.phase) ? value : finishValue(frame, source, wait.point, value, "");
    return finishValue(frame, source, wait.resume, result, "");
}
