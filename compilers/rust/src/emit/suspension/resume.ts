import { written, writtenReturn } from "../frame/events.js";
import { signalFailed, signalCompleted, signalClosed, signalExhausted } from "@program/targets/control/bodies";
import { proceed, continues } from "../statements/exits.js";
import { type Sequence, type StatementKind, Declare, ReturnValue } from "@core/bodies/statements";
import { type ExpressionKind, Wait, Literal, Read, Scalar } from "@core/bodies/expressions";
import { Point, type StatementRef } from "@core/bodies/structure";
import { Task, type Invocation } from "@program/targets/control/bodies";
import { type Use, type ItemDelivery, EntryKey, Finish, ReturnResult, Raise } from "@program/targets/control/events";
import { Ordered, type GeneralRef, type End, EndValue } from "@program/targets/control/cleanup";
import { AwaitResult } from "../../tree/statement.js";
import { TailValue } from "../../tree/expression.js";
import { directFuture, operand } from "../expressions/expression.js";
import { location } from "../expressions/places.js";
import { lastEnd, unchanged } from "../statements/exits.js";
import { childSuffix } from "./close.js";
import type { Block } from "../../tree/block.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Outcome } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { Error, is, type uint32 } from "@platform/core";
import { Impossible, Path, ValueDelivery, ErrorDelivery, ExhaustedDelivery } from "@program/targets/control/events";
import { Delivery as Receive } from "../../tree/statement.js";
import { contextIndex, eventAt, deliveryAt, outcomesAt } from "../frame/events.js";
import { depart, splitSignal } from "../statements/exits.js";
import { closePaused, closePoint } from "./close.js";

import type { mut } from "@platform/core";
import type { ExpressionId } from "../frame/frame.js";
export function awaitValue(
    frame: mut<Frame>,
    page: Source,
    wait: Suspension,
    task: ExpressionId,
    direct: boolean,
): ExpressionId {
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        if (active.context !== contextIndex(page.body, eventAt(page.body, wait.point), frame.context)) {
            continue;
        }
        const target = frame.fresh();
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
        return frame.tree.read(target);
    }
    throw new Error("Missing selected Rust task resumption");
}
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption, Delivery } from "@program/targets/control/events";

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

// Only combine the alternatives after checking every departure. No guard,
// intermediate installation, handler or second owner may be bypassed.
function sameResumeEnd(frame: Frame, page: Source, node: Sequence, wait: Suspension): boolean {
    if (
        wait.immediate === null ||
        rowCount(wait.cases) !== 1 ||
        !continues(frame, page, eventAt(page.body, wait.point))
    ) {
        return false;
    }
    const active = rowAt(wait.cases, 0);
    const event = eventAt(page.body, wait.resume);
    if (
        active.context !== contextIndex(page.body, eventAt(page.body, wait.point), frame.context) ||
        !continues(frame, page, event)
    ) {
        return false;
    }
    const closed: borrow<Outcome | null> = deliveryAt(
        page.body,
        eventAt(page.body, closePoint(page, wait, active)),
        wait,
        active,
    ).closed;
    if (!is<Path>(closed)) {
        return false;
    }
    const suffix = childSuffix(page, closed.transfer, active);
    if (!is<EntryKey>(suffix) || !lastEnd(page, node.scope, suffix, true)) {
        return false;
    }
    const answers = deliveryAt(page.body, event, wait, active);
    const completed: borrow<Outcome | null> = answers.completed;
    if (is<Path>(completed) && (!is<Point>(completed.transfer.arrival) || !unchanged(page, completed.transfer))) {
        return false;
    }
    const failed: borrow<Outcome | null> = deliveryAt(page.body, eventAt(page.body, wait.point), wait, active).failed;
    return (
        !is<Path>(failed) ||
        (is<Raise>(failed.transfer.pending.reason) &&
            is<Finish>(failed.transfer.arrival) &&
            rowCount(failed.transfer.continuation) === 0 &&
            lastEnd(page, node.scope, failed.transfer.entry, false))
    );
}

function sameReturnEnd(frame: Frame, page: Source, node: Sequence, id: StatementRef): boolean {
    const returned: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<ReturnValue<Use>>(returned)) {
        return false;
    }
    const install = returned.install;
    if (install !== null && !continues(frame, page, eventAt(page.body, install))) {
        return false;
    }
    const event = eventAt(page.body, returned.leave);
    if (!event.reachable || !continues(frame, page, event)) {
        return false;
    }
    const left: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
    if (is<Path>(left)) {
        return (
            is<ReturnResult>(left.transfer.pending.reason) &&
            is<Finish>(left.transfer.arrival) &&
            rowCount(left.transfer.continuation) === 0 &&
            lastEnd(page, node.scope, left.transfer.entry, false)
        );
    }
    return false;
}

function deliveredValue(frame: Frame, page: Source, use: Use): boolean {
    const conversion = use.convert;
    if (
        use.save !== null ||
        (conversion !== null && !continues(frame, page, eventAt(page.body, conversion))) ||
        !continues(frame, page, eventAt(page.body, use.observe)) ||
        !continues(frame, page, eventAt(page.body, use.handoff))
    ) {
        return false;
    }
    const expression = page.body.expression(use.expression);
    for (let i: uint32 = 0; i < rowCount(expression.events); i += 1) {
        const event = rowAt(expression.events, i);
        if (
            event.reachable &&
            (!continues(frame, page, event) || is<Path>(outcomesAt(page.body, event, frame.context).failed))
        ) {
            return false;
        }
    }
    const kind: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    if (is<Scalar<Use>>(kind)) {
        const right: borrow<Use | null> = kind.right;
        return deliveredValue(frame, page, kind.left) && (right === null || deliveredValue(frame, page, right));
    }
    return is<Literal | Read>(kind);
}

export function terminalAwait(frame: mut<Frame>, page: Source, node: Sequence): boolean {
    const count = rowCount(node.children);
    if (!is<Task>(page.body.form) || count < 2) {
        return false;
    }
    const id = rowAt(node.children, count - 1);
    const previous = rowAt(node.children, count - 2);
    const last: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    const before: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(previous).kind;
    if (
        !is<Declare<Use>>(before) ||
        !is<ReturnValue<Use>>(last) ||
        !page.body.statement(id).reachable ||
        !page.body.statement(previous).reachable ||
        !continues(frame, page, eventAt(page.body, before.complete))
    ) {
        return false;
    }
    const input: borrow<Use | null> = before.initial;
    const result: borrow<Use | null> = last.value;
    if (
        input === null ||
        input.save !== null ||
        result === null ||
        !page.body
            .expression(result.expression)
            .type.same(page.program.types.argument(page.body.signature.result.type, 0)) ||
        !continues(frame, page, eventAt(page.body, input.observe)) ||
        !continues(frame, page, eventAt(page.body, input.handoff))
    ) {
        return false;
    }
    const wait: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(input.expression).kind;
    if (
        !is<Wait<Use, Suspension>>(wait) ||
        !sameResumeEnd(frame, page, node, wait.waiting) ||
        !sameReturnEnd(frame, page, node, id) ||
        !deliveredValue(frame, page, result)
    ) {
        return false;
    }
    const region = rowAt(page.cleanup.regions, node.scope.position);
    if (region === null) {
        return false;
    }
    const order: borrow<Ordered | GeneralRef> = region.form;
    if (!is<Ordered>(order)) {
        return false;
    }
    const end: borrow<End> = rowAt(order.ends, rowCount(order.ends) - 1).work;
    const name = frame.name(before.binding);
    if (!is<EndValue>(end) || frame.tree.bindings.at(name).manual) {
        return false;
    }
    const child = directFuture(frame, page, wait.task);
    if (child === null) {
        return false;
    }
    const future = frame.crossValue(wait.waiting.point, child, false);
    frame.begin();
    const returned = operand(frame, page, result);
    const prefix = frame.end();
    const value = prefix.count === 0 ? returned : frame.expression(new TailValue(prefix, returned));
    const owner = location(frame, page, end.value);
    frame.statement(new AwaitResult(future, name, value, owner, page.layout.releaseExecutor(end.type) !== null));
    const waiting = eventAt(page.body, wait.waiting.point);
    const pending = eventAt(page.body, closePoint(page, wait.waiting, rowAt(wait.waiting.cases, 0)));
    const answers = outcomesAt(page.body, waiting, frame.context);
    const closing = outcomesAt(page.body, pending, frame.context);
    written(frame, page, waiting, signalCompleted, answers.completed);
    written(frame, page, waiting, signalFailed, answers.failed);
    written(frame, page, pending, signalClosed, closing.closed);
    writtenReturn(frame, page, id);
    return true;
}
