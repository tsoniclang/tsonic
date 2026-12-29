import type { Storage } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Task, SequenceBody, AsyncSequence } from "@program/targets/control/bodies";
import { Path, ErrorDelivery, ExhaustedDelivery, type Outcome } from "@program/targets/control/events";
import { ReadyTask, AsyncTask, Direct, IteratorBody, GatedBody } from "../../tree/routine.js";
import { Await, Syntax } from "../../tree/expression.js";
import { eventAt, resumeAt } from "../frame/events.js";
import { depart } from "../statements/exits.js";
import { applyChanges } from "../cleanup/ends.js";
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
    for (let i: uint32 = 0; i < rowCount(source.body.bindings); i += 1) {
        const storage: borrow<Storage> = rowAt(source.body.bindings, i).storage;
        if (storage.sharedCell || (storage.suspended && !rowAt(source.body.bindings, i).mode.owned())) {
            fields.push(i);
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

export function suspend(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): uint32 {
    const event = eventAt(source.body, wait.point);
    applyChanges(frame, source, event.changes);
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        closePaused(frame, source, wait, active);
    }
    const immediate = wait.immediate;
    if (immediate !== null && immediate.requiresInlineResume && !wait.turnRequired) {
        return frame.add(new Syntax(["", ".GetAwaiter().GetResult()"], [value]));
    }
    const task = wait.turnRequired ? frame.add(new Syntax(["", ".ConfigureAwait(global::System.Threading.Tasks.ConfigureAwaitOptions.ForceYielding)"], [value])) : value;
    const result = frame.add(new Await(task));
    const ready = eventAt(source.body, wait.resume);
    if (rowCount(ready.changes) !== 0) {
        const kept = frame.keep(result);
        applyChanges(frame, source, ready.changes);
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
        continueAt(frame, source, answer.failed);
    } else if (is<ExhaustedDelivery>(delivery)) {
        continueAt(frame, source, answer.exhausted);
    } else {
        continueAt(frame, source, answer.completed);
    }
}

function continueAt(frame: mut<Frame>, source: Source, next: Outcome | null): void {
    if (is<Path>(next)) {
        depart(frame, source, next.transfer);
    }
}
