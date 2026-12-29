import { signalClosed } from "@program/targets/control/bodies";
import { SequenceBody } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { Type } from "../../tree/type.js";
import type { Outcome } from "@program/targets/control/events";
import { redirect } from "../statements/exits.js";
import { Path, FinalizeAt } from "@program/targets/control/events";
import { eventAt, emitGroup, resumeAt, handled } from "../frame/events.js";
import { enterCleanup } from "../cleanup/entries.js";
import { Reference, Syntax } from "../../tree/expression.js";
import { Evaluate, Yield, Assign, Declare, If, Try } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, source: Source, initial: Suspension): void {
    const at = eventAt(source.body, initial.point);
    if (!at.reachable) {
        return;
    }
    const outcome: borrow<Outcome | null> = at.at(0).closed;
    handled(frame, at, 0, signalClosed, outcome);
    if (is<Path>(outcome)) {
        const block = frame.routine.child();
        frame.routine.enter(block);
        enterCleanup(frame, source, outcome.transfer, null);
        frame.routine.leave();
        if (frame.routine.blocks[block].nodes.len() !== 0) {
            if (is<SequenceBody>(source.body.form)) {
                frame.routine.enter(block);
                frame.emit(new Yield(null));
                frame.routine.leave();
            }
            frame.routine.unopened = block;
        }
    }
}

export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension, active: Resumption): void {
    const at = eventAt(source.body, wait.pending);
    if (!at.reachable) {
        return;
    }
    const closed: borrow<Outcome | null> = resumeAt(at, active.context).closed;
    handled(frame, at, active.context, signalClosed, closed);
    if (!is<Path>(closed)) {
        return;
    }
    const block = frame.routine.child();
    frame.routine.enter(block);
    const outstanding = active.outstanding;
    if (outstanding !== null) {
        const home = frame.homes.local(outstanding);
        const child = frame.add(new Reference(home));
        const detach = frame.add(new Syntax(["", ".Detach()"], [child]));
        frame.emit(new Evaluate(detach));
    }
    enterCleanup(frame, source, closed.transfer, null);
    frame.routine.leave();
    frame.routine.paused.push(block);
    if (active.offer !== null || outstanding !== null) {
        frame.routine.gated = true;
    }
}

export function emitOffer(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): void {
    const event = eventAt(source.body, wait.pending);
    if (!event.reachable || rowCount(wait.cases) === 0) {
        frame.emit(new Yield(value));
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const block = frame.routine.child();
        frame.routine.enter(block);
        const closed: borrow<Outcome | null> = event.at(group.representative).closed;
        offerGroup(frame, source, wait, value, closed);
        handled(frame, event, group, signalClosed, closed);
        frame.routine.leave();
        emitGroup(frame, event, group, rowCount(groups), block);
    }
}

function offerGroup(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32, closed: Outcome | null): void {
    if (!is<Path>(closed)) {
        frame.emit(new Yield(value));
        return;
    }
    const event = eventAt(source.body, wait.pending);
    const original = frame.claimed;
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const active = rowAt(wait.cases, i);
        const path: borrow<Outcome | null> = resumeAt(event, active.context).closed;
        const offer = active.offer;
        if (offer !== null && is<Path>(path) && path.transfer.entry.position === closed.transfer.entry.position) {
            frame.claimed = offer.position;
            break;
        }
    }
    const end = frame.routine.child();
    frame.routine.enter(end);
    enterCleanup(frame, source, closed.transfer, null);
    frame.routine.leave();
    frame.claimed = original;
    const first = closed.transfer.arrival;
    if (is<FinalizeAt>(first) && offerAtJoin(frame, first, end, value)) {
        return;
    }
    for (let i: uint32 = 0; i < rowCount(closed.transfer.continuation); i += 1) {
        const next = rowAt(closed.transfer.continuation, i);
        if (is<FinalizeAt>(next) && offerAtJoin(frame, next, end, value)) {
            return;
        }
    }
    if (frame.routine.blocks[end].nodes.len() === 0) {
        frame.emit(new Yield(value));
        return;
    }
    const held = frame.keep(value);
    const resumed = frame.temporary(new Type("bool"), "resumed");
    const before = frame.add(new Syntax(["false"], []));
    frame.emit(new Declare(resumed, before, false));
    const flag = frame.add(new Reference(resumed));
    const body = frame.routine.child();
    frame.routine.enter(body);
    frame.emit(new Yield(held));
    const after = frame.add(new Syntax(["true"], []));
    frame.emit(new Assign(flag, after, "="));
    frame.routine.leave();
    const finalizer = frame.routine.child();
    frame.routine.enter(finalizer);
    const interrupted = frame.add(new Syntax(["!", ""], [flag]));
    frame.emit(new If(interrupted, end, null));
    frame.routine.leave();
    frame.emit(new Try(body, null, null, finalizer));
}

function offerAtJoin(frame: mut<Frame>, destination: FinalizeAt, end: uint32, value: uint32): boolean {
    if (frame.joins.len() === 0) {
        return false;
    }
    const close = frame.routine.child();
    frame.routine.enter(close);
    const joined = redirect(frame, destination, null, null, end);
    frame.routine.leave();
    if (!joined) {
        return false;
    }
    frame.routine.resumeOnClose = true;
    const held = frame.keep(value);
    const flag = frame.add(new Syntax(["this.__resumeClose"], []));
    const armed = frame.add(new Syntax(["true"], []));
    frame.emit(new Assign(flag, armed, "="));
    frame.emit(new Yield(held));
    const interrupted = frame.add(new Syntax(["this.Interrupted"], []));
    frame.emit(new If(interrupted, close, null));
    const clear = frame.add(new Syntax(["false"], []));
    frame.emit(new Assign(flag, clear, "="));
    return true;
}
