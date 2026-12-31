import type { Id } from "@base/identity/id";
import { Sequence } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";
import type { StatementRef, BindingRef } from "@core/bodies/structure";
import { is } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import { Ordinary, Task } from "@program/targets/control/bodies";
import { Outcomes, ReturnResult, Normal } from "@program/targets/control/events";
import type { Context, ItemDelivery, Suspension, Use, Event } from "@program/targets/control/events";
import { kindVoid } from "@types/domains/domains";
import { crossesHandler } from "../cleanup/route.js";
import { settle } from "../expressions/places.js";
import { eventAt } from "../frame/events.js";
import { take, reference, integer } from "../frame/expression.js";
import { CatchBoundary, ReturnSlot } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { needsFrame } from "../../selection/frames.js";
import type { Order } from "../../selection/order.js";
import { Binding } from "../../tree/binding.js";

// Whether every way out of the body that comes to the finalizer goes on behind it.
export function oneWay(reading: Reading, finalizer: StatementRef, slot: ReturnSlot | null): boolean {
    const suite: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(finalizer).kind;
    if (!is<Sequence>(suite)) {
        return false;
    }
    const enter = eventAt(reading.body, suite.enter);
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    if (!is<Outcomes>(rows) && rowCount(rows) !== 1) {
        return false;
    }
    const context: borrow<Context> = enter.at(0).context;
    if (rowCount(context.waiting) === 0) {
        return false;
    }
    const reason = rowAt(context.waiting, 0).pending.reason;
    return is<Normal>(reason) || (slot !== null && slot.value !== null && is<ReturnResult>(reason));
}

// Whether the way with which the finalizer is entered comes to its end.
export function comes(exit: Event, entered: Outcomes): boolean {
    const rows: borrow<Outcomes | List<Outcomes>> = exit.outcomes;
    if (is<Outcomes>(rows) || rowCount(entered.context.waiting) === 0) {
        return true;
    }
    const entry = rowAt(entered.context.waiting, 0).entry;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        if (rowCount(row.context.waiting) !== 0 && rowAt(row.context.waiting, 0).entry === entry) {
            return true;
        }
    }
    return false;
}

export function receiveError(
    reading: Reading,
    frame: mut<Frame>,
    error: BindingRef | null,
    name: Id<Binding> | null,
): void {
    if (error !== null && name !== null) {
        const caught = reference(frame.link.tree, name);
        const failure = take(frame.link.tree, caught);
        settle(reading, frame, error, failure);
    }
}

// Whether the native function has a result, so that Mojo asks for a return on every way.
export function answers(reading: Reading): boolean {
    const form = reading.body.form;
    if (needsFrame(reading.body) || is<Task>(form)) {
        return true;
    }
    return is<Ordinary>(form) && !reading.program.types.kind(reading.body.signature.result.type).same(kindVoid);
}

// The loop around a `try` whose exits still have failing releases of outer scopes to run.
export function catchBoundary(
    reading: Reading,
    frame: mut<Frame>,
    id: StatementRef,
    body: StatementRef,
    handler: StatementRef,
): CatchBoundary | null {
    const inside: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(body).kind;
    const after: borrow<StatementKind<Use, Suspension, ItemDelivery>> = reading.body.statement(handler).kind;
    if (!is<Sequence>(inside) || !is<Sequence>(after)) {
        return null;
    }
    const inner = inside.scope.position;
    if (!crossesHandler(reading, inner, after.scope.position)) {
        return null;
    }
    const zero = integer(frame.link.tree, 0);
    const selector = frame.temporary(zero, false);
    return new CatchBoundary(id, inner, selector);
}

export function continued(frame: Frame, loop: StatementRef): boolean {
    const order: borrow<Order | null> = frame.order;
    return order === null || order.continued(loop);
}
