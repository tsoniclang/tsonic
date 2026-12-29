import type { Reading } from "../frame/source.js";
import { type Protocol, Cursor, Elements, type Traversal } from "@core/bodies/statements";
import { type borrow, is, type mut } from "@platform/core";
import { MoveValue, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { Subscript } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorGreaterEqual, operatorAdd, operatorIs } from "../../tree/operator.js";
import { Assign, For, If, While, Protect, Evaluate, jumpBreak } from "../../tree/statement.js";
import { counted } from "../adapters/view.js";
import { writeUse, required } from "../expressions/expression.js";
import { save } from "../expressions/places.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { binary, integer, method0, type ExpressionId } from "../frame/expression.js";
import { movedOut } from "../slots/moved.js";
import { awaitTask } from "../suspension/resume.js";
import { complete, follow } from "./exits.js";
import { writeStatement } from "./statement.js";
import type { Frame } from "../frame/frame.js";

export function request(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const protectedLoop = loop.close !== null;
    if (protectedLoop) {
        frame.begin();
    }
    if (is<Elements>(protocol) && loop.deliver.sourceUnchanged && loop.waiting === null && protocol.index === null) {
        const name = frame.name(loop.item);
        frame.begin();
        complete(reading, frame, loop.request);
        complete(reading, frame, loop.deliver.point);
        writeStatement(reading, frame, loop.body);
        complete(reading, frame, loop.onContinue);
        const body = frame.end();
        frame.statement(new For(name, source, body));
    } else {
        // The cursor was installed at source.save. The advance call names
        // that binding and performs its own receiver observation.
        const iterator = is<Cursor<Use>>(protocol) ? source : frame.temporary(source, !loop.source.mode.owned());
        let counter: ExpressionId | null = null;
        if (is<Elements>(protocol)) {
            const zero = integer(frame.link.tree, 0);
            counter = frame.temporary(zero, false);
        }
        frame.begin();
        complete(reading, frame, loop.request);
        if (is<Elements>(protocol) && counter !== null) {
            const index = counter;
            const size = counted(frame.link, iterator);
            const finished = binary(frame.link.tree, operatorGreaterEqual, index, size);
            stop(frame, finished);
            const binding = protocol.index;
            if (binding !== null) {
                save(reading, frame, binding, index);
            }
            const value = frame.link.tree.addExpression(new Subscript(iterator, index));
            deliver(reading, frame, loop, value);
            const one = integer(frame.link.tree, 1);
            const next = binary(frame.link.tree, operatorAdd, index, one);
            frame.statement(new Assign(index, next));
        } else {
            const advance = is<Cursor<Use>>(protocol)
                ? required(reading, frame, protocol.advance)
                : method0(frame.link.tree, iterator, "next");
            const waiting: borrow<Suspension | null> = loop.waiting;
            const next = waiting === null ? advance : awaitTask(reading, frame, waiting, advance);
            const result = frame.temporary(next, false);
            const none = frame.link.tree.addExpression(absent);
            const finished = binary(frame.link.tree, operatorIs, result, none);
            stop(frame, finished);
            const value = method0(frame.link.tree, result, "take");
            deliver(reading, frame, loop, value);
        }
        writeStatement(reading, frame, loop.body);
        complete(reading, frame, loop.onContinue);
        const body = frame.end();
        frame.statement(new While(null, body));
    }
    exhaust(reading, frame, loop);
    if (protectedLoop) {
        const code = frame.end();
        frame.begin();
        close(reading, frame, loop);
        const cleanup = frame.end();
        frame.statement(new Protect(code, null, cleanup));
    }
    complete(reading, frame, loop.onBreak);
}

export function deliver(
    reading: Reading,
    frame: mut<Frame>,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    const access = loop.deliver.access;
    const type = reading.body.binding(loop.item).type;
    const fromPlace = is<Elements>(loop.protocol) && is<MoveValue>(access);
    const value = fromPlace ? movedOut(frame.link, type, item) : item;
    save(reading, frame, loop.item, value);
    complete(reading, frame, loop.deliver.point);
}

export function exhaust(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const event = eventAt(reading.body, loop.exhausted);
    const edges = outcomesAt(event, frame.context);
    follow(reading, frame, edges.exhausted ?? edges.completed);
}

export function close(reading: Reading, frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const closing: borrow<Use | null> = loop.close;
    if (closing !== null) {
        const result = writeUse(reading, frame, closing);
        if (result !== null) {
            frame.statement(new Evaluate(result, true));
        }
        complete(reading, frame, closing.handoff);
    }
}

function stop(frame: mut<Frame>, test: ExpressionId): void {
    frame.begin();
    frame.statement(jumpBreak);
    const leave = frame.end();
    frame.statement(new If(test, leave, null));
}
