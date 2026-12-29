import { completeAt, enterCleanup, ContentCall } from "./entries.js";
import type { InstallValue } from "@program/targets/control/cleanup";
import type { Departure } from "@program/targets/control/events";
import type { Work } from "@program/targets/control/cleanup";
import { rowAt, rowCount } from "@platform/list";
import { BindingRef } from "@core/bodies/structure";
import { Guarded, Install, EndRange } from "@program/targets/control/cleanup";
import { applyChanges, writeEnd, flag } from "./ends.js";
import { location } from "../expressions/places.js";
import { mark } from "../frame/frame.js";
import { constantOperand } from "../values/constant.js";
import { Reference } from "../../tree/expression.js";
import { Label, Goto, If, Assign, Try, Raise, Evaluate } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { StepRef, Action } from "@program/targets/control/cleanup";

export function writeGeneral(
    frame: mut<Frame>,
    source: Source,
    start: StepRef,
    installation: uint32 | ContentCall | null,
): void {
    const rows = rowAt(source.cleanup.generals, start.plan.position);
    let first = start;
    while (true) {
        const step = rowAt(rows.steps, first.position);
        if (is<Guarded>(step)) {
            break;
        }
        action(frame, source, step, installation);
        const next = step.success;
        if (next === null) {
            return;
        }
        first = next;
    }
    const base = frame.nextLabel;
    const finish = base + rowCount(rows.steps);
    frame.nextLabel = finish + 1;
    let pending: uint32[] = [first.position];
    let written = new Set<uint32>();
    const origin = frame.line;
    for (let i: uint32 = 0; i < pending.len(); i += 1) {
        const at = pending[i];
        if (!written.insert(at)) {
            continue;
        }
        frame.emit(new Label(base + at));
        const row = rowAt(rows.steps, at);
        if (is<Guarded>(row)) {
            const test = flag(frame, row.sample, true);
            const yes = frame.routine.child();
            frame.routine.enter(yes);
            jump(frame, pending, row.yes, base, finish);
            frame.routine.leave();
            frame.emit(new If(test, yes, null));
            jump(frame, pending, row.no, base, finish);
            continue;
        }
        action(frame, source, row, installation);
        jump(frame, pending, row.success, base, finish);
    }
    frame.emit(new Label(finish));
    frame.line = origin;
}

function jump(frame: mut<Frame>, pending: mut<uint32[]>, next: StepRef | null, base: uint32, finish: uint32): void {
    if (next === null) {
        frame.emit(new Goto(finish));
    } else {
        pending.push(next.position);
        frame.emit(new Goto(base + next.position));
    }
}

function action(frame: mut<Frame>, source: Source, row: Action, installation: uint32 | ContentCall | null): void {
    const origin = frame.line;
    const failure: borrow<Departure | null> = row.failure;
    const block = frame.routine.child();
    frame.routine.enter(block);
    frame.line = mark(source.program, source.layout.sourceRoot, row.site);
    applyChanges(frame, source, row.before);
    const work: borrow<Work> = row.work;
    if (is<EndRange>(work) && is<ContentCall>(installation)) {
        const operation = installation.expression;
        frame.emit(new Evaluate(operation));
        frame.performed = operation;
    } else if (is<Install>(work)) {
        const entry = rowAt(source.cleanup.entries, work.entry.position);
        const target: borrow<InstallValue | null> = entry.install;
        if (target === null) {
            throw new Error("No value for a replacement installation");
        }
        const destination = location(frame, source, target.destination);
        const input = target.source;
        if (is<uint32>(installation)) {
            frame.emit(new Assign(destination, installation, "="));
        } else if (input === null) {
            throw new Error("Missing computed replacement at installation");
        } else if (is<BindingRef>(input)) {
            const index = frame.homes.local(input);
            const value = frame.add(new Reference(index));
            frame.emit(new Assign(destination, value, "="));
        } else {
            const operand = constantOperand(source.layout.shapes, input);
            if (operand === null) {
                throw new Error("No replacement constant");
            }
            const value = frame.add(move(operand));
            frame.emit(new Assign(destination, value, "="));
        }
        completeAt(frame, source, target.at);
    } else {
        writeEnd(frame, source, work);
    }
    frame.routine.leave();
    if (failure !== null) {
        const handler = frame.routine.child();
        frame.routine.enter(handler);
        enterCleanup(frame, source, failure, is<ContentCall>(installation) ? null : installation);
        if (frame.routine.blocks[handler].nodes.len() !== 0) {
            frame.emit(new Raise(null));
            frame.routine.leave();
            frame.emit(new Try(block, null, handler, null));
            frame.line = origin;
            return;
        }
        frame.routine.leave();
    }
    frame.routine.appendPrefix(block);
    frame.line = origin;
}
