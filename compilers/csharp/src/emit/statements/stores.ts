import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Store, type Update, Destructure } from "@core/bodies/statements";
import { type Use, type Outcome, Path, MoveValue } from "@program/targets/control/events";
import { eventAt, handled, emitGroup } from "../frame/events.js";
import { rowCount, rowAt } from "@platform/list";
import { signalCompleted, signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import { enterCleanup, completeAt } from "../cleanup/entries.js";
import { StepRef, Arrive, Action, Install } from "@program/targets/control/cleanup";
import { Try, Assign, Declare as NativeDeclare, Evaluate as NativeEvaluate, If } from "../../tree/statement.js";
import type { Point } from "@core/bodies/structure";
import { writeUse } from "../expressions/expression.js";
import { type Expression, Reference, Syntax, FieldAccess } from "../../tree/expression.js";
import { extentOf, elementOf } from "../values/array.js";
import { collectTail, appendTail } from "./iteration.js";
import { growList } from "../values/growth.js";
import { deliverValue } from "../values/union.js";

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
    frame.grown = false;
}

export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    if (frame.grown) {
        growList(frame, location, value);
    } else {
        frame.emit(new Assign(location, value, "="));
    }
    completeAt(frame, source, at);
    return location;
}

export function storePlace(frame: mut<Frame>, source: Source, use: Use, repeated: boolean): uint32 {
    const target = writeUse(frame, source, use);
    if (!repeated || use.save !== null) {
        return target;
    }
    let base = target;
    while (true) {
        const operand: borrow<Expression> = frame.routine.expressions[base];
        if (is<FieldAccess>(operand)) {
            base = operand.receiver;
            continue;
        }
        if (is<Reference>(operand)) {
            if (base === target) {
                return target;
            }
            if (!operand.constant && !operand.address && !operand.take && operand.fields.len() === 0) {
                const root = frame.routine.variables[operand.slot];
                if (root.localStorage && root.mode.isEmpty() && !root.captured && !root.type.address) {
                    return target;
                }
            }
        }
        break;
    }
    return frame.hold(target, "ref ");
}

export function bindParts(frame: mut<Frame>, source: Source, node: Destructure<Use>, base: uint32): void {
    const owner = frame.routine.expressionTypes[base];
    const count = node.count;
    if (count !== null) {
        const size = extentOf(frame, base);
        frame.emit(new NativeDeclare(frame.homes.local(count), size, false));
    }
    const skipped = node.skipped;
    if (skipped !== null) {
        const slot = frame.homes.local(skipped);
        const type = frame.routine.variables[slot].type;
        const empty = frame.add(new Syntax([type.listForm.isEmpty() ? "default" : "[]"], []));
        frame.emit(new NativeDeclare(slot, empty, false));
    }
    const take = is<MoveValue>(node.source.access);
    let rest = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const item = rowAt(node.parts, i);
        const field = item.field;
        const selector: borrow<Use | null> = item.selector;
        const target = item.binding;
        const position = field ?? i;
        const index =
            selector === null ? frame.add(new Syntax([`${position}U`], [])) : writeUse(frame, source, selector);
        if (target !== null) {
            const home = frame.homes.local(target);
            if (item.rest) {
                rest = true;
                collectTail(frame, base, home, position);
            } else {
                const value =
                    field !== null && !owner.block && !owner.view
                        ? frame.add(new FieldAccess(base, owner.keyword, field))
                        : elementOf(frame, base, index, take, false);
                if (count !== null && (owner.block || owner.view)) {
                    const size = frame.add(new Reference(frame.homes.local(count)));
                    const original = source.body.expression(node.source.expression).type;
                    const element = source.program.types.argument(original, 0);
                    const staged = deliverValue(frame, source, element, source.body.binding(target).type, value);
                    const safe = frame.add(
                        new Syntax(["(uint)", " < (uint)", " ? ", " : default"], [index, size, staged]),
                    );
                    frame.emit(new NativeDeclare(home, safe, false));
                } else {
                    frame.emit(new NativeDeclare(home, value, false));
                }
            }
        } else if (skipped !== null) {
            const home = frame.homes.local(skipped);
            const size = count === null ? extentOf(frame, base) : frame.add(new Reference(frame.homes.local(count)));
            const present = frame.add(new Syntax(["(uint)", " < (uint)", ""], [index, size]));
            const block = frame.routine.child();
            frame.routine.enter(block);
            const receiver = frame.add(new Reference(home));
            const value = elementOf(frame, base, index, take, false);
            const call = frame.add(new Syntax(["", ".Add(", ")"], [receiver, value]));
            frame.emit(new NativeEvaluate(call));
            frame.routine.leave();
            frame.emit(new If(present, block, null));
        }
        completeAt(frame, source, item.acquire);
    }
    if (skipped !== null && take && !rest && owner.block) {
        appendTail(frame, base, frame.homes.local(skipped), rowCount(node.parts));
    }
}
