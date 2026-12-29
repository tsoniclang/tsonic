import { pointer } from "../../layout/loan.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Protocol } from "@core/bodies/statements";
import type { Outcome } from "@program/targets/control/events";
import { Error, is, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Cursor, Elements, Producer, Scalars } from "@core/bodies/statements";
import { Path, MoveValue, CopyValue } from "@program/targets/control/events";
import { Evaluate, Request, RequestExits, Traversal as NativeLoop, Hold, exitLoop } from "../../tree/statement.js";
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

export function request(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    source: ExpressionId,
): void {
    const kind: borrow<Protocol<Use>> = loop.protocol;
    const target = frame.name(loop.item);
    const request = eventAt(page.body, loop.request);
    applyChanges(frame, request.changes);

    if (is<Cursor<Use>>(kind)) {
        const next = operand(frame, page, kind.advance);
        frame.statement(new Hold(target, next));
        return;
    }
    if (is<Producer>(kind)) {
        frame.begin();
        exhaust(frame, page, loop);
        const exhausted = frame.end();
        const home = frame.cursor;
        if (home === null) throw new Error("Missing Rust producer");
        const waiting: borrow<Suspension | null> = loop.waiting;
        if (waiting !== null) {
            for (let i: uint32 = 0; i < rowCount(waiting.cases); i += 1) {
                const active = rowAt(waiting.cases, i);
                if (active.context === frame.context) suspend(frame, page, waiting, active);
            }
        }
        const answers = outcomesAt(request, frame.context);
        const failure: borrow<Outcome | null> = answers.failed;
        frame.begin();
        if (is<Path>(failure)) depart(frame, page, failure.transfer);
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
    const index = is<Elements>(kind) ? kind.index : null;
    const scalar = is<Scalars>(kind);
    const changing = !scalar && !loop.deliver.sourceUnchanged;
    const binding = page.body.binding(loop.item);
    const copy =
        !scalar &&
        !is<MoveValue>(access) &&
        (is<CopyValue>(access) || !pointer(page.program, binding.type, binding.mode, page.layout));
    let iter = source;
    if (scalar) iter = frame.expression(new Method(source, "chars"));
    else if (!changing && index !== null) {
        const method = is<MoveValue>(access)
            ? "into_iter"
            : page.body.binding(loop.item).mode.mutable()
              ? "iter_mut"
              : "iter";
        const collection = frame.expression(new Method(source, method));
        iter = frame.expression(new Method(collection, "enumerate"));
    }
    frame.iterator = new NativeLoop(iter, target, index === null ? null : frame.name(index), copy, changing);
}

export function deliver(
    frame: mut<Frame>,
    page: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    item: ExpressionId,
): void {
    const event = eventAt(page.body, loop.deliver.point);
    applyChanges(frame, event.changes);
    const outcome: borrow<Outcome | null> = outcomesAt(event, frame.context).completed;
    if (is<Path>(outcome)) depart(frame, page, outcome.transfer);
}

export function exhaust(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const result: borrow<Outcome | null> = outcomesAt(eventAt(page.body, loop.request), frame.context).exhausted;
    if (is<Path>(result)) depart(frame, page, result.transfer);
    else {
        const currentLoop = frame.currentLoop;
        frame.statement(exitLoop(currentLoop));
    }
}

export function close(frame: mut<Frame>, page: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const close: borrow<Use | null> = loop.close;
    if (close !== null) {
        const action = writeUse(frame, page, close);
        if (action !== null) frame.statement(new Evaluate(action));
    }
}
