import { ExpressionRef } from "@core/bodies/structure";
import { kindVoid } from "@types/domains/domains";
import { Error, is } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { signalFailed, signalCompleted, signalClosed, signalExhausted } from "@program/targets/control/bodies";
import { Impossible, Path, ValueDelivery, ErrorDelivery, ExhaustedDelivery } from "@program/targets/control/events";
import type { Outcome, Suspension, Resumption, Delivery } from "@program/targets/control/events";
import { proceed, depart } from "../cleanup/entries.js";
import { written, contextIndex, eventAt, deliveryAt } from "../frame/events.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { splitSignal } from "../cleanup/entries.js";
import { closePaused, closePoint } from "./close.js";
import type { Block } from "../../tree/block.js";
import { Delivery as Receive } from "../../tree/statement.js";

export function awaitValue(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    task: ExpressionId,
    direct: boolean,
): ExpressionId | null {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== contextIndex(page.body, eventAt(page.body, wait.point), frame.context)) {
            continue;
        }
        const owner = wait.point.node;
        const unit =
            is<ExpressionRef>(owner) && page.program.types.kind(page.body.expression(owner).type).same(kindVoid);
        const target = unit ? null : frame.fresh();
        const closed = suspend(frame, page, wait, active);
        const answer = deliveryAt(page.body, eventAt(page.body, wait.point), wait, active);
        const failure: borrow<Outcome | null> = answer.failed;
        const event = eventAt(page.body, wait.point);
        frame.begin();
        if (!is<Path>(failure) || !splitSignal(frame, page, event, signalFailed, null)) {
            written(frame, page, event, signalFailed, failure);
            if (is<Path>(failure)) {
                depart(frame, page, failure.transfer, null, null);
            }
        }
        const failed = frame.end();
        if (is<Impossible>(answer.completed)) {
            // A task without a result never completes.
            written(frame, page, event, signalCompleted, answer.completed);
        }
        frame.statement(new Receive(task, target, is<Path>(failure) ? failed : null, closed, direct));
        for (let j: uint32 = 0; j < rowCount(active.deliveries); j += 1) {
            const delivery = rowAt(active.deliveries, j);
            if (is<ValueDelivery>(delivery)) {
                resume(frame, page, wait, active, delivery);
            }
        }
        return target === null ? null : frame.tree.read(target);
    }
    throw new Error("Missing selected Rust task resumption");
}

export function suspend(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): Block | null {
    proceed(frame, page, wait.point);
    const closed: borrow<Outcome | null> = deliveryAt(
        page.body,
        eventAt(page.body, closePoint(page, wait, active)),
        wait,
        active,
    ).closed;
    if (!is<Path>(closed)) {
        written(frame, page, eventAt(page.body, closePoint(page, wait, active)), signalClosed, closed);
        return null;
    }
    frame.begin();
    closePaused(frame, page, wait, active);
    return frame.end();
}

export function resume(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    active: Resumption,
    delivery: Delivery,
): void {
    const at = is<ErrorDelivery | ExhaustedDelivery>(delivery) ? wait.point : wait.resume;
    const event = eventAt(page.body, at);
    if (!event.reachable) {
        return;
    }
    const answers = deliveryAt(page.body, event, wait, active);
    const outcome: borrow<Outcome | null> = is<ErrorDelivery>(delivery)
        ? answers.failed
        : is<ExhaustedDelivery>(delivery)
          ? answers.exhausted
          : answers.completed;
    const selected = is<ErrorDelivery>(delivery)
        ? signalFailed
        : is<ExhaustedDelivery>(delivery)
          ? signalExhausted
          : signalCompleted;
    written(frame, page, event, selected, outcome);
    if (is<Path>(outcome)) {
        depart(frame, page, outcome.transfer, null, null);
    }
}
