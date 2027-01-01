import { conditionRole } from "@program/targets/selection/suggestions";
import { type Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Suspension, type Outcome, Path } from "@program/targets/control/events";
import { eventAt, handled, emitGroup, resumeAt } from "../frame/events.js";
import { signalClosed, SequenceBody } from "@program/targets/control/bodies";
import { enterCleanup } from "../cleanup/entries.js";
import { Yield, Declare, Assign, If, Try } from "../../tree/statement.js";
import { rowCount, rowAt } from "@platform/list";
import { Suspend } from "@core/bodies/structure";
import { Type } from "../../tree/type.js";
import { Child, Negated, Syntax, Reference } from "../../tree/expression.js";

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

export function closePaused(frame: mut<Frame>, source: Source, wait: Suspension): uint32 | null {
    const event = eventAt(source.body, wait.point);
    const groups = source.cleanup.nativeGroups(event);
    const block = frame.routine.child();
    frame.routine.enter(block);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const closed: borrow<Outcome | null> = event.at(group.representative).closed;
        handled(frame, event, group, signalClosed, closed);
        if (is<Path>(closed)) {
            const work = frame.routine.child();
            frame.routine.enter(work);
            const prior = frame.claimed;
            if (is<Suspend>(event.phase)) {
                for (let j: uint32 = 0; j < rowCount(wait.cases); j += 1) {
                    const active = rowAt(wait.cases, j);
                    const child = active.outstanding;
                    if (active.context === group.representative && child !== null) {
                        frame.claimed = child.position;
                        break;
                    }
                }
            }
            enterCleanup(frame, source, closed.transfer, null);
            frame.claimed = prior;
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), work);
        }
    }
    frame.routine.leave();
    return frame.routine.blocks[block].nodes.len() === 0 ? null : block;
}

export function emitOffer(frame: mut<Frame>, source: Source, wait: Suspension, value: uint32): void {
    const event = eventAt(source.body, wait.point);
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
    const event = eventAt(source.body, wait.point);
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
    if (frame.routine.blocks[end].nodes.len() === 0) {
        frame.emit(new Yield(value));
        return;
    }
    const held = frame.keep(value);
    const resumed = frame.temporary(new Type("bool"), conditionRole.names(null));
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
    const interrupted = frame.add(new Negated(new Child(flag)));
    frame.emit(new If(interrupted, end, null));
    frame.routine.leave();
    frame.emit(new Try(body, null, null, finalizer));
}
