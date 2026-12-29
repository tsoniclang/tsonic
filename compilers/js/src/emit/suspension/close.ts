import type { Id } from "@base/identity/id";
import { Binding } from "../../tree/binding.js";
import type { Block } from "../../tree/block.js";
import { TruthLiteral } from "../../tree/literal.js";
import { Assign } from "../../tree/expression.js";
import { operatorOr } from "../../tree/operator.js";
import { Caught, Constant, If, Protect, Raise } from "../../tree/statement.js";
import { binary, reference } from "../frame/expression.js";
import { type mut } from "@platform/core";
import { rowAt } from "@platform/list";
import { type Resumption, type Suspension } from "@program/targets/control/events";
import { onExit } from "../cleanup/entries.js";
import { eventAt } from "../frame/events.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { activeCase } from "./resume.js";

export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    const position = activeCase(frame, source, initial);
    closePaused(frame, source, initial, rowAt(initial.cases, position));
}

export function closePaused(frame: mut<Frame>, source: Source, waiting: Suspension, active: Resumption): void {
    const event = eventAt(source.body, waiting.point);
    onExit(frame, source, event.at(active.context).closed);
}

export function beginClose(frame: mut<Frame>): void {
    if (frame.handlers === 0) {
        return;
    }
    frame.guardedOffers += 1;
    let flag = frame.closing;
    if (flag === null) {
        flag = frame.link.tree.bindings.add(new Binding("closing"));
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

export function preserveClose(frame: mut<Frame>, body: Block): Block {
    const flag = frame.closing;
    if (flag === null) {
        return body;
    }
    const previous = frame.link.tree.bindings.add(new Binding("wasClosing"));
    const error = frame.link.tree.bindings.add(new Binding("error"));
    const current = reference(frame.link.tree, flag);
    const saved = reference(frame.link.tree, previous);
    const no = frame.link.tree.addExpression(new TruthLiteral(false));
    const clear = frame.link.tree.addExpression(new Assign(current, no));
    const either = binary(frame.link.tree, operatorOr, current, saved);
    const restore = frame.link.tree.addExpression(new Assign(current, either));
    frame.enter();
    frame.statement(new Constant(previous, current));
    frame.effect(clear);
    frame.enter();
    frame.effect(restore);
    const raised = reference(frame.link.tree, error);
    frame.statement(new Raise(raised));
    const caught = frame.leave();
    const handler = frame.link.tree.block(caught);
    frame.statement(new Protect(body, new Caught(error, handler, null)));
    // Native return, break and continue skip the normal restoration below.
    frame.effect(restore);
    const wrapped = frame.leave();
    return frame.link.tree.block(wrapped);
}
