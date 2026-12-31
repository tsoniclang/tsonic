import { signalClosed as closed } from "@program/targets/control/bodies";

import { writeSignal } from "../cleanup/entries.js";
import type { Id } from "@base/identity/id";
import { Binding } from "../../tree/binding.js";
import { TruthLiteral } from "../../tree/literal.js";
import { If, Raise } from "../../tree/statement.js";
import { reference } from "../frame/expression.js";
import type { mut } from "@platform/core";
import type { Suspension } from "@program/targets/control/events";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    closePaused(frame, source, initial);
}

export function closePaused(frame: mut<Frame>, source: Source, waiting: Suspension): void {
    const event = eventAt(source.body, waiting.point);
    writeSignal(frame, source, event, closed, null);
}

export function beginClose(frame: mut<Frame>): void {
    if (frame.handlers.count() === 0) {
        return;
    }
    let flag = frame.closing;
    if (flag === null) {
        flag = frame.link.tree.bindings.add(new Binding("closing", 1));
        frame.closing = flag;
    }
    const yes = frame.link.tree.addExpression(new TruthLiteral(true));
    frame.setSlot(flag, yes, true);
}

export function bypassClosed(frame: mut<Frame>, caught: Id<Binding>): void {
    const flag = frame.closing;
    if (flag === null) {
        return;
    }
    const closing = reference(frame.link.tree, flag);
    const error = reference(frame.link.tree, caught);
    frame.enter();
    frame.statement(new Raise(error));
    const items = frame.leave();
    const block = frame.link.tree.block(items);
    frame.statement(new If(closing, block, null));
}
