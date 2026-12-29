import { signalReplacement, writtenSignal, signalCompleted } from "@program/targets/control/bodies";
import { completeAt, enterCleanup } from "../cleanup/entries.js";
import { Reference, type Expression } from "../../tree/expression.js";
import { writeUse } from "../expressions/expression.js";
import { rowCount } from "@platform/list";
import { Arrive, Install, Action, StepRef } from "@program/targets/control/cleanup";
import { rowAt } from "@platform/list";
import { eventAt, emitGroup, handled } from "../frame/events.js";
import { Try, Assign } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Point } from "@core/bodies/structure";
import { type Use, type Outcome, Path } from "@program/targets/control/events";
import type { Store, Update } from "@core/bodies/statements";

export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    location: uint32,
    value: uint32,
): void {
    const at = eventAt(source.body, node.replace);
    if (!at.reachable) {
        return;
    }
    const groups = source.cleanup.nativeGroups(at);
    const count = rowCount(groups);
    const prepared = count > 1 ? frame.keep(value) : value;
    for (let i: uint32 = 0; i < count; i += 1) {
        const group = rowAt(groups, i);
        const replacement = at.at(group.representative).replacement;
        const arm = frame.routine.child();
        frame.routine.enter(arm);
        if (replacement === null) {
            const done: borrow<Outcome | null> = at.at(group.representative).completed;
            handled(frame, at, group, signalCompleted, done);
            if (is<Path>(done)) {
                enterCleanup(frame, source, done.transfer, null);
            }
            install(frame, source, node.install, location, prepared);
        } else {
            frame.emission.handle(at, group, signalReplacement, writtenSignal);
            const entry = rowAt(source.cleanup.entries, replacement.position);
            const start = entry.start;
            let direct = false;
            if (
                is<StepRef>(start) &&
                is<Arrive>(entry.success) &&
                rowCount(entry.sample) === 0 &&
                rowCount(entry.changes) === 0
            ) {
                const step = rowAt(rowAt(source.cleanup.generals, start.plan.position).steps, start.position);
                direct =
                    is<Action>(step) &&
                    is<Install>(step.work) &&
                    step.success === null &&
                    step.failure === null &&
                    rowCount(step.before) === 0;
            }
            if (direct) {
                install(frame, source, node.install, location, prepared);
            } else {
                const held = count > 1 ? prepared : frame.keep(prepared);
                if (entry.install !== null) {
                    enterCleanup(frame, source, replacement, held);
                } else {
                    const body = frame.routine.child();
                    frame.routine.enter(body);
                    enterCleanup(frame, source, replacement, held);
                    frame.routine.leave();
                    const finalizer = frame.routine.child();
                    frame.routine.enter(finalizer);
                    install(frame, source, node.install, location, held);
                    frame.routine.leave();
                    frame.emit(new Try(body, null, null, finalizer));
                }
            }
        }
        frame.routine.leave();
        emitGroup(frame, at, group, count, arm);
    }
}

export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    frame.emit(new Assign(location, value, "="));
    completeAt(frame, source, at);
    return location;
}

export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    const target = writeUse(frame, source, use);
    if (!repeated || use.save !== null) {
        return target;
    }
    const operand: borrow<Expression> = frame.routine.expressions[target];
    if (is<Reference>(operand)) {
        return target;
    }
    return frame.hold(target, "ref ");
}
