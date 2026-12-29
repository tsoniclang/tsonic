import { is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Point } from "@core/bodies/structure";
import { SequenceBody, AsyncSequence, Task } from "@program/targets/control/bodies";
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
import { enterCleanup } from "../cleanup/entries.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Departure, Pending, Arrival } from "@program/targets/control/events";

export function depart(frame: mut<Frame>, exit: Departure): void {
    const payload = exit.pending.payload;
    const saved = frame.result;
    if (payload !== null && saved !== null && !is<Raise>(exit.pending.reason)) {
        const target = frame.name(payload);
        frame.statement(new Hold(target, saved));
        frame.result = null;
    }
    enterCleanup(frame, exit);
    finishInterval(frame, exit);
    frame.result = saved;
}

export function arrive(frame: mut<Frame>, arrival: Arrival, pending: Pending): void {
    const reason = pending.reason;
    if (is<CatchAt>(arrival)) {
        const error = arrival.error;
        const target = error === null ? frame.handler(arrival.handler.position) : frame.name(error);
        frame.statement(new CatchError(target));
        return;
    }
    if (is<FinalizeAt>(arrival)) {
        const index = frame.routes.count();
        frame.statement(new Pause(arrival.body.position, index, is<Raise>(reason)));
        return;
    }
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
    const value = error ? null : payload === null ? frame.result : frame.local(payload);
    const form = frame.body.form;
    if (is<SequenceBody | AsyncSequence>(form)) {
        frame.statement(new Complete(value, error, is<Closing>(reason)));
        return;
    }
    if (is<ReturnResult | Raise | Closing>(reason) || is<Finish>(arrival)) {
        frame.statement(new Return(value, !error && (frame.body.signature.fails || is<Task>(form)), error));
    }
}

export function finishInterval(frame: mut<Frame>, exit: Departure): void {
    const arrival = exit.arrival;
    if (is<FinalizeAt>(arrival)) {
        const index = frame.routes.count();
        frame.begin();
        if (rowCount(exit.continuation) > 0) arrive(frame, rowAt(exit.continuation, 0), exit.pending);
        const continuation = frame.end();
        const failed = is<Raise>(exit.pending.reason);
        frame.routes.append(frame.link.tree.addStatement(new Resume(index, continuation, failed)));
        frame.routeLabels.append(arrival.body.position);
        frame.statement(new Pause(arrival.body.position, index, failed));
        return;
    }
    arrive(frame, arrival, exit.pending);
}
