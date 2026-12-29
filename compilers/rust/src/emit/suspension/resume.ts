import { rowAt, rowCount } from "@platform/list";
import { Error, is, type uint32 } from "@platform/core";
import { Path, ValueDelivery, ErrorDelivery, ExhaustedDelivery } from "@program/targets/control/events";
import { Delivery as Receive } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { applyChanges } from "../cleanup/ends.js";
import { depart } from "../statements/exits.js";
import { closePaused } from "./close.js";

import type { mut } from "@platform/core";
import type { ExpressionId } from "../frame/frame.js";
export function awaitValue(frame: mut<Frame>, wait: Suspension, task: ExpressionId): ExpressionId {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== frame.context) continue;
        const target = frame.fresh();
        suspend(frame, wait, active);
        const closed = frame.closing;
        const answer = outcomesAt(eventAt(frame.body, wait.resume), active.context);
        const failure = answer.failed;
        frame.begin();
        if (is<Path>(failure)) depart(frame, failure.transfer);
        const failed = frame.end();
        frame.statement(
            new Receive(
                task,
                target,
                is<Path>(failure) ? failed : null,
                closed,
                !wait.turnRequired && !frame.body.canSuspend,
            ),
        );
        for (let j: uint32 = 0; j < rowCount(active.deliveries); j += 1) {
            const delivery = rowAt(active.deliveries, j);
            if (is<ValueDelivery>(delivery)) resume(frame, wait, active, delivery);
        }
        return frame.link.tree.read(target);
    }
    throw new Error("Missing selected Rust task resumption");
}
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

export function suspend(frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    applyChanges(frame, eventAt(frame.body, wait.point).changes);
    if (!wait.cancellable) {
        frame.closing = null;
        return;
    }
    frame.begin();
    closePaused(frame, wait, active);
    frame.closing = frame.end();
}

export function resume(frame: mut<Frame>, wait: Suspension, active: Resumption, delivery: Delivery): void {
    const event = eventAt(frame.body, wait.resume);
    const answers = outcomesAt(event, active.context);
    const outcome = is<ErrorDelivery>(delivery)
        ? answers.failed
        : is<ExhaustedDelivery>(delivery)
          ? answers.exhausted
          : answers.completed;
    applyChanges(frame, event.changes);
    if (is<Path>(outcome)) depart(frame, outcome.transfer);
}
