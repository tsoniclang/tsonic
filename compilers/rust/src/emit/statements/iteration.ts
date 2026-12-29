import { Error, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Cursor, Elements, Producer, Scalars } from "@core/bodies/statements";
import { Path, MoveValue, CopyValue } from "@program/targets/control/events";
import { Evaluate, Request, RequestExits, ReadNext, Hold, exitLoop } from "../../tree/statement.js";
import { Method } from "../../tree/expression.js";
import { operand, writeUse } from "../expressions/expression.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { applyChanges } from "../cleanup/ends.js";
import { suspend } from "../suspension/resume.js";
import { depart } from "./exits.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Traversal } from "@core/bodies/statements";
import type { ItemDelivery, Suspension, Use } from "@program/targets/control/events";

export function request(frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>, source: ExpressionId): void {
    const kind = loop.protocol;
    const target = frame.name(loop.item);
    const request = eventAt(frame.body, loop.request);
    applyChanges(frame, request.changes);
    frame.begin();
    exhaust(frame, loop);
    const exhausted = frame.end();
    if (is<Cursor<Use>>(kind)) {
        const next = operand(frame, kind.advance);
        frame.statement(new Hold(target, next));
        return;
    }
    if (is<Producer>(kind)) {
        const home = frame.cursor;
        if (home === null) throw new Error("Missing Rust producer");
        const waiting = loop.waiting;
        if (waiting !== null) {
            for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
                const active = rowAt(waiting.cases, i);
                if (active.context === frame.context) suspend(frame, waiting, active);
            }
        }
        const answers = outcomesAt(request, frame.context);
        const failure = answers.failed;
        frame.begin();
        if (is<Path>(failure)) depart(frame, failure.transfer);
        const failed = frame.end();
        const exits = new RequestExits(
            exhausted,
            is<Path>(failure) ? failed : null,
            waiting === null ? null : frame.closing,
        );
        frame.statement(new Request(home, target, waiting !== null, exits));
        return;
    }
    const access = loop.deliver.access;
    const method = is<Scalars>(kind)
        ? "chars"
        : is<MoveValue>(access)
          ? "into_iter"
          : frame.body.binding(loop.item).mode.mutable()
            ? "iter_mut"
            : "iter";
    const iter = frame.expression(new Method(source, method));
    frame.iterator = is<Elements>(kind) && kind.index !== null ? frame.expression(new Method(iter, "enumerate")) : iter;
    const index = is<Elements>(kind) ? kind.index : null;
    frame.statement(
        new ReadNext(
            frame.currentLoop,
            target,
            index === null ? null : frame.name(index),
            exhausted,
            is<CopyValue>(access),
        ),
    );
}

export function deliver(frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>, item: ExpressionId): void {
    const event = eventAt(frame.body, loop.deliver.point);
    applyChanges(frame, event.changes);
    const outcome = outcomesAt(event, frame.context).completed;
    if (is<Path>(outcome)) depart(frame, outcome.transfer);
}

export function exhaust(frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const result = outcomesAt(eventAt(frame.body, loop.request), frame.context).exhausted;
    if (is<Path>(result)) depart(frame, result.transfer);
    else frame.statement(exitLoop(frame.currentLoop));
}

export function close(frame: mut<Frame>, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const close = loop.close;
    if (close !== null) {
        const action = writeUse(frame, close);
        if (action !== null) frame.statement(new Evaluate(action));
    }
}
