import { exhausted } from "../cleanup/groups.js";
import { writeSignal, complete } from "../cleanup/entries.js";
import { IdList } from "@base/identity/list";
import { type Traversal } from "@core/bodies/statements";
import { type borrow, is, type mut } from "@platform/core";
import { CopyValue, type ItemDelivery, type Suspension, type Use } from "@program/targets/control/events";
import { type Expression } from "../../tree/expression.js";
import { operatorAwait } from "../../tree/operator.js";
import { Break, If } from "../../tree/statement.js";
import { copied } from "../adapters/helper.js";
import { suspend, resume } from "../suspension/resume.js";
import { protectedOperation, writeUse } from "../expressions/expression.js";
import { eventAt } from "../frame/events.js";
import { unary, type ExpressionId, invokeMember, member } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../values/address.js";
import { declare } from "../frame/declarations.js";

export type Walk = Traversal<Use, Suspension, ItemDelivery>;

export function deliver(frame: mut<Frame>, source: Source, loop: Walk, value: Stored): void {
    const type = source.body.binding(loop.item).type;
    const item = is<CopyValue>(loop.deliver.access)
        ? new Stored(copied(frame.link, source.layout, type, value.value), null)
        : value;
    declare(frame, source, loop.item, item);
    complete(frame, source, loop.deliver.point);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Walk): void {
    const event = eventAt(source.body, loop.exhausted);
    writeSignal(frame, source, event, exhausted, null);
}

export function close(frame: mut<Frame>, source: Source, loop: Walk): void {
    const release: borrow<Use | null> = loop.close;
    if (release !== null) {
        const result = writeUse(frame, source, release);
        frame.effect(result.value);
    }
}

export function advance(frame: mut<Frame>, source: Source, loop: Walk, sequence: ExpressionId): void {
    const request = eventAt(source.body, loop.request);
    const waiting: borrow<Suspension | null> = loop.waiting;
    frame.enter();
    const argumentsList = new IdList<Expression>();
    const call = invokeMember(frame.link.tree, sequence, "next", argumentsList);
    const requested = protectedOperation(frame, source, request, new Stored(call, null), false);
    let result = frame.keep(requested.value, "next");
    if (waiting !== null) {
        const at = eventAt(source.body, waiting.point);
        if (at.reachable) {
            suspend(frame, source, waiting);
        }
        frame.enter();
        const value = unary(frame.link.tree, operatorAwait, result);
        const awaited = protectedOperation(frame, source, at, new Stored(value, null), false);
        result = frame.keep(awaited.value, "item");
        if (at.reachable) {
            resume(frame, source, waiting);
        } else {
            complete(frame, source, waiting.ready);
        }
    }
    const done = member(frame.link.tree, result, "done");
    frame.enter();
    exhaust(frame, source, loop);
    frame.statement(new Break(null));
    const items = frame.leave();
    const end = frame.link.tree.block(items);
    frame.statement(new If(done, end, null));
    complete(frame, source, loop.request);
    const item = member(frame.link.tree, result, "value");
    deliver(frame, source, loop, new Stored(item, null));
}
