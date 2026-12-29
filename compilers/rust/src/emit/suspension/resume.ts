import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Outcome } from "@program/targets/control/events";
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
export function awaitValue(frame: mut<Frame>, page: Source, wait: Suspension, task: ExpressionId): ExpressionId {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== frame.context) continue;
        const target = frame.fresh();
        suspend(frame, page, wait, active);
        const closed = frame.closing;
        const answer = outcomesAt(eventAt(page.body, wait.resume), active.context);
        const failure: borrow<Outcome | null> = answer.failed;
        frame.begin();
        if (is<Path>(failure)) depart(frame, page, failure.transfer);
        const failed = frame.end();
        const producer = wait.immediate;
        const mode =
            producer === null
                ? null
                : !wait.turnRequired || producer.requiresInlineResume
                  ? 3
                  : page.layout.releasePolicy(page.program.types.argument(page.body.expression(producer.call).type, 0));
        frame.statement(new Receive(task, target, is<Path>(failure) ? failed : null, closed, mode));
        for (let j: uint32 = 0; j < rowCount(active.deliveries); j += 1) {
            const delivery = rowAt(active.deliveries, j);
            if (is<ValueDelivery>(delivery)) resume(frame, page, wait, active, delivery);
        }
        return frame.tree.read(target);
    }
    throw new Error("Missing selected Rust task resumption");
}
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

export function suspend(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): void {
    applyChanges(frame, eventAt(page.body, wait.point).changes);
    const closed: borrow<Outcome | null> = outcomesAt(eventAt(page.body, wait.pending), active.context).closed;
    if (!is<Path>(closed)) {
        frame.closing = null;
        return;
    }
    frame.begin();
    closePaused(frame, page, wait, active);
    const completedBlock = frame.end();
    frame.closing = completedBlock;
}

export function resume(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    const event = eventAt(page.body, wait.resume);
    const answers = outcomesAt(event, active.context);
    const outcome: borrow<Outcome | null> = is<ErrorDelivery>(delivery)
        ? answers.failed
        : is<ExhaustedDelivery>(delivery)
          ? answers.exhausted
          : answers.completed;
    applyChanges(frame, event.changes);
    if (is<Path>(outcome)) depart(frame, page, outcome.transfer);
}
