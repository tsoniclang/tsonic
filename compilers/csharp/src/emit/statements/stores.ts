import { adapt, Conversion } from "../values/optional.js";
import { ended } from "../values/transfer.js";
import { type Work, Action, Arrive, EndValue, Install, NoWork, StepRef } from "@program/targets/control/cleanup";
import type { EntryKey } from "@program/targets/control/events";
import { platformOwner } from "../../layout/class.js";
import { type Frame, discard, finishNever } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Store, type Update, Destructure } from "@core/bodies/statements";
import { type Use, type Outcome, Path, MoveValue } from "@program/targets/control/events";
import { eventAt, handled, emitGroup } from "../frame/events.js";
import { rowCount, rowAt } from "@platform/list";
import type { TypeId } from "@types/rows/type-rows";
import { signalCompleted, signalReplacement, writtenSignal } from "@program/targets/control/bodies";
import { enterCleanup, completeAt } from "../cleanup/entries.js";
import { Assign, Declare as NativeDeclare, Evaluate as NativeEvaluate, If } from "../../tree/statement.js";
import type { Point, StatementRef } from "@core/bodies/structure";
import { writeTarget, writeUse } from "../expressions/expression.js";
import { requireLocation } from "../expressions/places.js";
import {
    CheckedElement,
    Binary,
    Child,
    type Expression,
    type Operand,
    Reference,
    Syntax,
    runtimeCall,
    FieldAccess,
    Literal,
} from "../../tree/expression.js";
import { indexCast, extentOf, elementOf, ElementUse } from "../values/array.js";
import { Type } from "../../tree/type.js";
import { collectTail, appendTail } from "./iteration.js";
import { growList, onlyInstalls } from "../values/growth.js";
import { armOf } from "../values/place.js";
import { arithmetic, operation } from "../values/number.js";
import { protectedValue, finishValue } from "../expressions/calls.js";
import { modeWrapping } from "@types/domains/operators";
import { tagged } from "../../layout/union.js";
import { deliverValue } from "../values/union.js";

// The CLR can throw from Dispose even when there is no source hook.
// Only combine a straight end and its installation, without any intervening work.
function exchangesOwner(source: Source, replacement: EntryKey, node: Store<Use> | Update<Use>): boolean {
    const entry = rowAt(source.cleanup.entries, replacement.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        !is<Arrive>(entry.success) ||
        entry.install === null ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0
    ) {
        return false;
    }
    const step = rowAt(rowAt(source.cleanup.generals, start.plan.position).steps, start.position);
    if (!is<Action>(step) || step.failure !== null || rowCount(step.before) !== 0) {
        return false;
    }
    const end: borrow<Work> = step.work;
    const next = step.success;
    if (
        !is<EndValue>(end) ||
        end.hook !== null ||
        next === null ||
        !end.type.same(source.body.expression(node.place.expression).type) ||
        !platformOwner(source.program, end.type)
    ) {
        return false;
    }
    const last = rowAt(rowAt(source.cleanup.generals, next.plan.position).steps, next.position);
    return (
        is<Action>(last) &&
        is<Install>(last.work) &&
        last.work.entry.position === replacement.position &&
        last.success === null &&
        last.failure === null &&
        rowCount(last.before) === 0
    );
}

function savedReplacement(frame: Frame, source: Source, node: Store<Use> | Update<Use>, value: uint32): boolean {
    if (!is<Store<Use>>(node)) {
        return false;
    }
    const saved = node.value.save;
    const operand: borrow<Expression> = frame.routine.expressions[value];
    if (
        saved === null ||
        !is<Reference>(operand) ||
        !operand.plainLocal() ||
        frame.homes.local(saved) !== operand.slot
    ) {
        return false;
    }
    const binding = source.body.binding(saved);
    const local = frame.routine.variables[operand.slot];
    return (
        binding.mode.owned() &&
        binding.temporary &&
        !binding.storage.escapes &&
        !binding.storage.sharedCell &&
        !binding.storage.requiresBacking &&
        !local.captured &&
        !local.conditional &&
        local.backing.isEmpty() &&
        local.mode.isEmpty() &&
        !local.type.address &&
        !local.type.view &&
        local.type.keyword === frame.routine.expressionTypes[value].keyword
    );
}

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
    const saved = savedReplacement(frame, source, node, value);
    const prepared = count > 1 && !saved ? frame.keep(value) : value;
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
            if (onlyInstalls(source, replacement)) {
                install(frame, source, node.install, location, prepared);
            } else if (exchangesOwner(source, replacement, node)) {
                frame.requests.runtime.place = true;
                const outer = frame.type;
                frame.type = frame.routine.expressionTypes[prepared];
                const swap = frame.add(runtimeCall("Place", [".Exchange(ref ", ", ", ")"], [location, prepared]));
                const old = frame.keep(swap);
                frame.type = outer;
                completeAt(frame, source, node.install);
                const close = ended(frame, frame.routine.expressionTypes[prepared], old);
                frame.emit(new NativeEvaluate(close));
            } else {
                const held = count > 1 || saved ? prepared : frame.keep(prepared);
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
                    frame.protect(body, finalizer);
                }
            }
        }
        frame.routine.leave();
        emitGroup(frame, at, group, count, arm);
    }
    frame.grown = false;
}

// `x = x + n` is written as `x += n`. It reads and writes the place once.
function assigned(frame: Frame, location: uint32, value: uint32): Assign {
    const sum: borrow<Expression> = frame.routine.expressions[value];
    if (!is<Binary>(sum) || sum.modular || sum.text || sum.pointerIdentity) {
        return new Assign(location, value, "=");
    }
    const left: borrow<Operand> = sum.left;
    const right: borrow<Operand> = sum.right;
    const cast = sum.cast;
    if (
        !is<Child>(left) ||
        !is<Child>(right) ||
        !samePlace(frame, left.index, location) ||
        cast === null ||
        cast.keyword !== frame.routine.expressionTypes[location].keyword
    ) {
        return new Assign(location, value, "=");
    }
    return new Assign(location, right.index, sum.operator + "=");
}

function samePlace(frame: Frame, left: uint32, location: uint32): boolean {
    if (left === location) {
        return true;
    }
    const read: borrow<Expression> = frame.routine.expressions[left];
    const place: borrow<Expression> = frame.routine.expressions[location];
    return (
        is<Reference>(read) &&
        is<Reference>(place) &&
        read.plainLocal() &&
        place.plainLocal() &&
        read.slot === place.slot
    );
}

// Nothing else happens at this event: no other way out and no cleanup.
export function uneventful(source: Source, at: Point): boolean {
    const event = eventAt(source.body, at);
    const groups = source.cleanup.nativeGroups(event);
    if (!event.reachable || rowCount(groups) !== 1) {
        return false;
    }
    const choices = event.at(rowAt(groups, 0).representative);
    const replacement = choices.replacement;
    const completed: borrow<Outcome | null> = choices.completed;
    return (
        (replacement === null || onlyInstalls(source, replacement)) &&
        !is<Path>(choices.failed) &&
        (!is<Path>(completed) || idle(source, completed.transfer.entry))
    );
}

// Control goes on after this entry, and no work, no test and no change of a flag belongs to it.
function idle(source: Source, key: EntryKey): boolean {
    const entry = rowAt(source.cleanup.entries, key.position);
    return (
        is<NoWork>(entry.start) &&
        is<Arrive>(entry.success) &&
        rowCount(entry.sample) === 0 &&
        rowCount(entry.changes) === 0
    );
}

export function install(frame: mut<Frame>, source: Source, at: Point, location: uint32, value: uint32): uint32 {
    if (is<Literal>(frame.routine.expressions[location])) {
        if (!is<Literal | Reference>(frame.routine.expressions[value])) {
            discard(frame, value);
        }
    } else if (frame.grown) {
        growList(frame, location, value);
    } else {
        frame.emit(assigned(frame, location, value));
    }
    completeAt(frame, source, at);
    return location;
}

export function oldValue(frame: mut<Frame>, source: Source, place: Use, target: uint32): uint32 {
    const id = source.body.expression(place.expression).type;
    if (!frame.routine.expressionTypes[target].nullable() || tagged(source.program, id)) {
        return target;
    }
    const previous = frame.type;
    const read = armOf(frame, source, target, id, id);
    frame.type = previous;
    return read;
}

export function storePlace(frame: mut<Frame>, source: Source, use: Use): uint32 {
    const written = writeTarget(frame, source, use, use.mode.mutable(), null);
    const step: borrow<Expression> = frame.routine.expressions[written];
    if (!is<Syntax>(step) || step.children.len() !== 1) {
        return written;
    }
    // A narrowed payload read is a value. Preserve the nullable home for the store.
    const home: uint32 = step.children[0];
    const type = frame.routine.expressionTypes[home];
    const converted = type.optional && !frame.routine.expressionTypes[written].optional;
    return (step.projection && type.nullable()) || (!step.projection && converted) ? home : written;
}

// Whether the place is an element that a call with a check reaches, or a field of one.
export function readsElement(frame: Frame, target: uint32): boolean {
    let base = target;
    while (true) {
        const place: borrow<Expression> = frame.routine.expressions[base];
        if (!is<FieldAccess>(place)) {
            return is<CheckedElement>(place);
        }
        base = place.receiver;
    }
}

// The same place for a read and a later store. Only a place that needs work to reach is kept as a reference.
export function keptPlace(frame: mut<Frame>, source: Source, use: Use, target: uint32): uint32 {
    if (use.save !== null) {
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
            if (!operand.constant && !operand.address && operand.fields.len() === 0) {
                const root = frame.routine.variables[operand.slot];
                const fixed = root.mode.isEmpty() ? root.localStorage : !root.rebound;
                if (fixed && !root.captured && !root.type.address) {
                    return target;
                }
            }
        }
        break;
    }
    requireLocation(frame, source, use);
    return frame.hold(target, "ref ", source.body.expression(use.expression).names);
}

function partUse(source: Source, list: TypeId, index: uint32, take: boolean): ElementUse {
    return new ElementUse(index, source.program.types.argument(list, 0), take, false);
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
    const whole = source.body.expression(node.source.expression).type;
    let rest = false;
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const item = rowAt(node.parts, i);
        const field = item.field;
        const selector: borrow<Use | null> = item.selector;
        const target = item.binding;
        const position = field ?? i;
        const outer = frame.type;
        if (selector === null) {
            frame.type = new Type("uint");
        }
        const index =
            selector === null ? frame.add(new Syntax([`${position}U`], [])) : writeUse(frame, source, selector);
        frame.type = outer;
        const cast = indexCast(frame, index);
        if (target !== null) {
            const home = frame.homes.local(target);
            if (item.rest) {
                rest = true;
                collectTail(frame, source, base, target, position);
            } else {
                const value =
                    field !== null && !owner.block && !owner.view
                        ? frame.add(new FieldAccess(base, owner.struct(), field))
                        : elementOf(frame, source, base, partUse(source, whole, index, take));
                if (count !== null && (owner.block || owner.view)) {
                    const size = frame.add(new Reference(frame.homes.local(count)));
                    const element = source.program.types.argument(whole, 0);
                    const staged = deliverValue(
                        frame,
                        source,
                        new Conversion(element, source.body.binding(target).type),
                        value,
                        frame.routine.variables[home].type,
                    );
                    const safe = frame.add(new Syntax([cast, " < ", " ? ", " : default"], [index, size, staged]));
                    frame.emit(new NativeDeclare(home, safe, false));
                } else {
                    const part = adapt(frame, value, frame.routine.variables[home].type);
                    frame.emit(new NativeDeclare(home, part, false));
                }
            }
        } else if (skipped !== null) {
            const home = frame.homes.local(skipped);
            const size = count === null ? extentOf(frame, base) : frame.add(new Reference(frame.homes.local(count)));
            const present = frame.add(new Syntax([cast, " < ", ""], [index, size]));
            const block = frame.routine.child();
            frame.routine.enter(block);
            const receiver = frame.add(new Reference(home));
            const value = elementOf(frame, source, base, partUse(source, whole, index, take));
            const call = frame.add(new Syntax(["", ".Add(", ")"], [receiver, value]));
            frame.emit(new NativeEvaluate(call));
            frame.routine.leave();
            frame.emit(new If(present, block, null));
        }
        completeAt(frame, source, item.acquire);
    }
    if (skipped !== null && take && !rest && owner.block) {
        appendTail(frame, source, base, skipped, rowCount(node.parts));
    }
}

// `place += value` reads and writes the place in one step.
function updatesAtOnce(source: Source, node: Update<Use>, direct: boolean): boolean {
    return (
        direct &&
        arithmetic(node.operation) !== null &&
        !node.operation.policy.same(modeWrapping) &&
        uneventful(source, node.compute) &&
        uneventful(source, node.replace)
    );
}

export function writeUpdate(frame: mut<Frame>, source: Source, id: StatementRef, node: Update<Use>): void {
    const reached = storePlace(frame, source, node.place);
    const saved = node.saved;
    let target = saved === null ? reached : keptPlace(frame, source, node.place, reached);
    const previous = frame.type;
    const read = oldValue(frame, source, node.place, target);
    frame.type = frame.routine.expressionTypes[read];
    let left = read;
    if (saved !== null) {
        const home = frame.homes.local(saved);
        frame.emit(new NativeDeclare(home, read, false));
        left = frame.add(new Reference(home));
    }
    const prefix = frame.routine.child();
    frame.routine.enter(prefix);
    completeAt(frame, source, node.old);
    const right = writeUse(frame, source, node.right);
    frame.routine.leave();
    const work = frame.routine.blocks[prefix].nodes.len() !== 0;
    if (saved === null && (work || !updatesAtOnce(source, node, read === target))) {
        const type = frame.type;
        target = keptPlace(frame, source, node.place, reached);
        left = oldValue(frame, source, node.place, target);
        frame.type = type;
    }
    if (work) {
        frame.routine.appendPrefix(prefix);
    }
    if (!eventAt(source.body, node.right.observe).reachable) {
        finishNever(frame, right);
        frame.type = previous;
        return;
    }
    const value = operation(frame, node.operation, left, right);
    const checked = protectedValue(frame, source, eventAt(source.body, node.compute), value, "");
    const result = finishValue(frame, source, node.compute, checked, "");
    replace(frame, source, node, target, result);
    frame.type = previous;
}
