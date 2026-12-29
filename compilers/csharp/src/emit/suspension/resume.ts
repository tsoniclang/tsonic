import { signalCompleted, signalExhausted, signalFailed } from "@program/targets/control/bodies";
import { completeAt, completedAt } from "../cleanup/entries.js";
import type { Storage } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { Path, ErrorDelivery, ExhaustedDelivery, type Outcome } from "@program/targets/control/events";
import { ReadyTask, AsyncTask, Direct, IteratorBody, GatedBody } from "../../tree/routine.js";
import { protectedValue } from "../expressions/calls.js";
import { Await } from "../../tree/expression.js";
import { eventAt, resumeAt, handled } from "../frame/events.js";
import { depart } from "../statements/exits.js";
import { closePaused } from "./close.js";
import type { Frame } from "../frame/frame.js";
import type { Execution, Routine } from "../../tree/routine.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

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
    completeAt(frame, source, wait.point);
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        closePaused(frame, source, wait, active);
    }
    const awaited = frame.add(new Await(value, job));
    const result = protectedValue(frame, source, eventAt(source.body, wait.pending), awaited, "");
    const completes = completedAt(source, wait.resume);
    if (completes) {
        const kept = frame.keep(result);
        completeAt(frame, source, wait.resume);
        return kept;
    }
    return result;
}

export function resume(
    frame: mut<Frame>,
    source: Source,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    const point = is<ErrorDelivery>(delivery) ? wait.pending : wait.resume;
    const at = eventAt(source.body, point);
    const answer = resumeAt(at, active.context);
    if (is<ErrorDelivery>(delivery)) {
        handled(frame, at, active.context, signalFailed, answer.failed);
        continueAt(frame, source, answer.failed);
    } else if (is<ExhaustedDelivery>(delivery)) {
        handled(frame, at, active.context, signalExhausted, answer.exhausted);
        continueAt(frame, source, answer.exhausted);
    } else {
        handled(frame, at, active.context, signalCompleted, answer.completed);
        continueAt(frame, source, answer.completed);
    }
}

function continueAt(frame: mut<Frame>, source: Source, next: Outcome | null): void {
    if (is<Path>(next)) {
        depart(frame, source, next.transfer);
    }
}
