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
    const held = frame.keep(value);
    applyChanges(frame, source, at.changes);
    const entry = rowAt(source.cleanup.entries, replacement.position);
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

export function install(
    frame: mut<Frame>,
    source: Source,
    at: Point,
    location: uint32,
    value: uint32,
): uint32 {
        frame.emit(new Assign(location, value, "="));
        applyChanges(frame, source, eventAt(source.body, at).changes);
        return location;
}
