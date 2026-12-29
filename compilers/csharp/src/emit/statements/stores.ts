import { Read, Projection, Field, ArmValue, type ExpressionKind } from "@core/bodies/expressions";
import type { Invocation } from "@program/targets/control/bodies";
import type { Suspension } from "@program/targets/control/events";
import { writeUse } from "../expressions/expression.js";
import { rowCount } from "@platform/list";
import { Arrive, Install, Action, StepRef } from "@program/targets/control/cleanup";
import { rowAt } from "@platform/list";
import { eventAt, outcomesAt } from "../frame/events.js";
import { applyChanges } from "../cleanup/ends.js";
import { enterCleanup } from "../cleanup/entries.js";
import { Try, Assign } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Point } from "@core/bodies/structure";
import type { Use } from "@program/targets/control/events";
import type { Store, Update } from "@core/bodies/statements";

export function replace(
    frame: mut<Frame>,
    source: Source,
    node: Store<Use> | Update<Use>,
    location: uint32,
    value: uint32,
): void {
    const at = eventAt(source.body, node.replace);
    const choices = outcomesAt(at, frame.context);
    const replacement = choices.replacement;
    if (replacement === null) {
        applyChanges(frame, source, at.changes);
        install(frame, source, node.install, location, value);
        return;
    }
    const entry = rowAt(source.cleanup.entries, replacement.position);
    const start = entry.start;
    if (
        is<StepRef>(start) &&
        is<Arrive>(entry.success) &&
        rowCount(entry.sample) === 0 &&
        rowCount(entry.changes) === 0
    ) {
        const step = rowAt(rowAt(source.cleanup.generals, start.plan.position).steps, start.position);
        if (
            is<Action>(step) &&
            is<Install>(step.work) &&
            step.success === null &&
            step.failure === null &&
            rowCount(step.before) === 0 &&
            rowCount(at.changes) === 0
        ) {
            install(frame, source, node.install, location, value);
            return;
        }
    }
    const held = frame.keep(value);
    applyChanges(frame, source, at.changes);
    if (entry.install !== null) {
        enterCleanup(frame, source, replacement, held);
        return;
    }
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

export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    frame.emit(new Assign(location, value, "="));
    applyChanges(frame, source, eventAt(source.body, at).changes);
    return location;
}

export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    const target = writeUse(frame, source, use);
    if (!repeated || use.save !== null) {
        return target;
    }
    let current = use.expression;
    while (true) {
        const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(current).kind;
        if (is<Read>(node)) {
            return target;
        }
        if (!is<Projection<Use>>(node) || !is<Field | ArmValue>(node.part)) {
            return frame.hold(target, "ref ");
        }
        if (node.base.save !== null) {
            return target;
        }
        current = node.base.expression;
    }
}
