import type { Source } from "../frame/source.js";
import { is, Error, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Point } from "@core/bodies/structure";
import { ConstructorBody, SequenceBody, AsyncSequence, Task } from "@program/targets/control/bodies";
import {
    BreakTo,
    ContinueAt,
    ReturnResult,
    Raise,
    Closing,
    CatchAt,
    FinalizeAt,
    Finish,
    Normal,
} from "@program/targets/control/events";
import {
    Return,
    Finish as Complete,
    Pause,
    Resume,
    exitLoop,
    nextIteration,
    CatchError,
    Hold,
} from "../../tree/statement.js";
import { Arrive, NoWork } from "@program/targets/control/cleanup";
import { completeReceiver } from "../expressions/construction.js";
import { enterCleanup } from "../cleanup/entries.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

export function directFinish(page: Source, exit: Departure): boolean {
    if (!is<Finish>(exit.arrival) || rowCount(exit.changes) !== 0) return false;
    let key = exit.entry;
    for (let i: uint32 = 0; i < rowCount(page.cleanup.entries); i += 1) {
        const entry = rowAt(page.cleanup.entries, key.position);
        if (!is<NoWork>(entry.start) || rowCount(entry.sample) !== 0 || rowCount(entry.changes) !== 0) return false;
        const next = entry.success;
        if (is<Arrive>(next)) return true;
        key = next;
    }
    return false;
}

export function depart(frame: mut<Frame>, page: Source, exit: Departure): void {
    const payload = exit.pending.payload;
    const previous = frame.result;
    const form = page.body.form;
    if (previous === null && is<ConstructorBody>(form) && is<ReturnResult>(exit.pending.reason))
        frame.result = completeReceiver(frame, page, form.receiver);
    const saved = frame.result;
    const direct = directFinish(page, exit);
    if (!direct && payload !== null && saved !== null && !is<Raise>(exit.pending.reason)) {
        const target = frame.name(payload);
        frame.statement(new Hold(target, saved));
        frame.result = null;
    }
    enterCleanup(frame, page, exit);
    finishInterval(frame, page, exit);
    frame.result = previous;
}

export function arrive(frame: mut<Frame>, page: Source, arrival: Arrival, pending: Pending): void {
    const reason = pending.reason;
    if (is<CatchAt>(arrival)) {
        const error = arrival.error;
        const target = error === null ? frame.handler(arrival.handler.position) : frame.name(error);
        frame.statement(new CatchError(target));
        return;
    }
    if (is<FinalizeAt>(arrival)) throw new Error("Missing Rust finalizer continuation");
    if (is<BreakTo>(reason)) {
        frame.statement(exitLoop(reason.loop.position));
        return;
    }
    if (is<ContinueAt>(reason)) {
        frame.statement(nextIteration(reason.loop.position));
        return;
    }
    if (is<Point>(arrival)) return;
    const payload = pending.payload;
    const error = is<Raise>(reason);
    const value = error ? null : frame.result !== null || payload === null ? frame.result : frame.local(payload);
    const form = page.body.form;
    if (is<SequenceBody | AsyncSequence | Task>(form)) {
        frame.statement(new Complete(value, error, is<Closing>(reason)));
        return;
    }
    if (is<ReturnResult | Raise | Closing>(reason) || is<Finish>(arrival)) {
        frame.statement(new Return(value, !error && page.body.signature.fails, error));
    }
}

export function finishInterval(frame: mut<Frame>, page: Source, exit: Departure): void {
    continueAt(frame, page, exit, exit.arrival, 0);
}

function continueAt(frame: mut<Frame>, page: Source, exit: Departure, arrival: Arrival, next: uint32): void {
    if (!is<FinalizeAt>(arrival)) {
        arrive(frame, page, arrival, exit.pending);
        return;
    }
    const label = arrival.body.position;
    const failed = is<Raise>(exit.pending.reason);
    const source = exit.pending.payload;
    const payload = is<ReturnResult>(exit.pending.reason) && source !== null ? frame.name(source) : null;
    if (payload !== null) frame.carrying.insert(label, 0, 1);
    frame.begin();
    if (next < rowCount(exit.continuation)) {
        continueAt(frame, page, exit, rowAt(exit.continuation, next), next + 1);
    }
    const continuation = frame.end();
    const index = frame.routes.count();
    const resume = new Resume(index, continuation, failed, payload);
    frame.routes.append(frame.tree.addStatement(resume));
    frame.routeLabels.append(label);
    frame.statement(new Pause(label, index, failed, payload));
}
