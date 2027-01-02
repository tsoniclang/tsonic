import {
    Cursor,
    Declare as SelectedDeclare,
    Elements,
    type Loop,
    Producer,
    type Protocol,
    type StatementKind,
    Store,
    type Traversal,
    Update,
} from "@core/bodies/statements";
import { BindingRef } from "@core/bodies/structure";
import { type List, rowAt, rowCount } from "@platform/list";
import { signalExhausted, signalLeft, type Storage } from "@program/targets/control/bodies";
import {
    Action,
    Arrive,
    EndValue,
    Ordered,
    type OrderedEnd,
    ReleaseStorage,
    type Step,
    type Work,
} from "@program/targets/control/cleanup";
import {
    CopyValue,
    type Event,
    type ItemDelivery,
    type Location,
    MoveValue,
    type Outcome,
    Path,
    type Suspension,
    type Use,
} from "@program/targets/control/events";
import { indexRole } from "@program/targets/selection/suggestions";
import { retainedLoan } from "../../layout/loan.js";
import { Child, loanPlace, Negated, Reference, runtimeCall, Syntax } from "../../tree/expression.js";
import { Variable } from "../../tree/routine.js";
import { Break, Declare, Evaluate, For, If } from "../../tree/statement.js";
import { Type } from "../../tree/type.js";
import { completeAt } from "../cleanup/entries.js";
import { finishValue, protectedValue } from "../expressions/calls.js";
import { writeUse } from "../expressions/expression.js";
import { emitGroup, eventAt, handled } from "../frame/events.js";
import { type Frame, retainLocal } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { suspend } from "../suspension/resume.js";
import { hasEnd, localType } from "../types/declared.js";
import { elementOf, ElementUse, enumerate, extentOf, indexCast } from "../values/array.js";
import { adapt } from "../values/optional.js";
import { armOf } from "../values/place.js";
import { copied, ended, taken } from "../values/transfer.js";
import { presence } from "../values/union.js";
import { depart } from "./exits.js";

export function request(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    producer: uint32,
): uint32 {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const waiting: borrow<Suspension | null> = loop.waiting;
    const at = eventAt(source.body, loop.request);
    if (is<Cursor<Use>>(protocol)) {
        const value = writeUse(frame, source, protocol.advance);
        return waiting === null
            ? protectedValue(frame, source, at, value, "")
            : suspend(frame, source, waiting, value, true);
    }
    const outer = frame.type;
    frame.type = new Type("bool");
    let next: uint32;
    if (is<Producer>(protocol) && waiting === null) {
        const home = frame.homes.local(loop.item);
        if (!frame.routine.variables[home].conditional) {
            frame.emit(new Declare(home, null, false));
        }
        const test = frame.type;
        frame.type = frame.routine.variables[home].type;
        const item = frame.add(new Reference(home));
        frame.type = test;
        next = frame.add(new Syntax(["", ".MoveNext(out ", ")"], [producer, item]));
    } else {
        next = frame.add(new Syntax(["", waiting === null ? ".MoveNext()" : ".MoveNextAsync()"], [producer]));
    }
    const result =
        waiting === null ? protectedValue(frame, source, at, next, "") : suspend(frame, source, waiting, next, false);
    frame.type = outer;
    return result;
}

export function deliver(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    value: uint32,
): void {
    const home = frame.homes.local(loop.item);
    if (frame.routine.expressionTypes[value].address && !frame.routine.variables[home].mode.isEmpty()) {
        retainLocal(frame, home, value);
    } else {
        frame.emit(new Declare(home, value, false));
    }
    completeAt(frame, source, loop.deliver.point);
}

export function exhaust(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): void {
    const at = eventAt(source.body, loop.request);
    if (at.reachable) {
        const groups = source.cleanup.nativeGroups(at);
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            const group = rowAt(groups, i);
            const outcome: borrow<Outcome | null> = at.at(group.representative).exhausted;
            handled(frame, at, group, signalExhausted, outcome);
            if (is<Path>(outcome)) {
                const block = frame.routine.child();
                frame.routine.enter(block);
                depart(frame, source, outcome.transfer);
                frame.routine.leave();
                emitGroup(frame, at, group, rowCount(groups), block);
            }
        }
    }
    implicitLeave(frame, source, eventAt(source.body, loop.exhausted));
}

function close(frame: mut<Frame>, source: Source, loop: Traversal<Use, Suspension, ItemDelivery>, value: uint32): void {
    const close: borrow<Use | null> = loop.close;
    if (close !== null) {
        const action = writeUse(frame, source, close);
        frame.emit(new Evaluate(action));
    } else if (requestWork(source, eventAt(source.body, loop.onBreak))) {
        completeAt(frame, source, loop.onBreak);
        return;
    } else if (is<Producer>(loop.protocol)) {
        const finish =
            loop.waiting === null
                ? ended(frame, frame.routine.expressionTypes[value], value)
                : frame.add(new Syntax(["await ", ".DisposeAsync()"], [value]));
        frame.emit(new Evaluate(finish));
    }
    completeAt(frame, source, loop.onBreak);
}

export function traversalElement(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    collection: uint32,
    index: uint32,
): uint32 {
    const binding = source.body.binding(loop.item);
    const home = frame.homes.local(loop.item);
    const item = frame.routine.variables[home];
    // An iteration reads the same element as a subscript. A local union
    // view can use that place directly, without constructing a descriptor.
    if (
        item.type.unionLoan &&
        !retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), binding.storage)
    ) {
        let local = new Variable(localType(source.layout.shapes, frame.scopes, binding.type), "in ", item.scope);
        local.name = item.name;
        frame.routine.variables[home] = local;
    }
    const type = frame.routine.expressionTypes[collection];
    const union = frame.routine.variables[home].type.unionLoan;
    if (
        !retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), binding.storage) ||
        (!union && frame.routine.variables[home].mode.isEmpty()) ||
        !type.partAfter(false).isEmpty() ||
        type.stackOnly ||
        type.listForm === "list"
    ) {
        const use = new ElementUse(index, binding.type, is<MoveValue>(loop.deliver.access), binding.mode.mutable());
        const wanted = frame.routine.variables[home].type;
        frame.type = wanted;
        const element = elementOf(frame, source, collection, use);
        return adapt(frame, element, wanted);
    }
    frame.type = frame.routine.variables[home].type;
    // A retained union loan carries the location of its active arm.
    // Project it from the indexed owner before the next iteration.
    frame.type.address = !union;
    const part = type.listForm === "array" ? "a[(int)i]" : "a.Element(i)";
    const cast = indexCast(frame, index);
    const loan = frame.add(
        runtimeCall("Loan", [".Index(", ", " + cast, `, static (a, i) => ref ${part})`], [collection, index]),
    );
    return union ? frame.add(runtimeCall("UnionLoan", [".From(", ")"], [loan])) : loan;
}

export function traversalSource(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
): uint32 {
    const saved = loop.source.save;
    if (saved !== null && loop.deliver.sourceUnchanged) {
        const storage: borrow<Storage> = source.body.binding(saved).storage;
        const slot = frame.homes.local(saved);
        const previous = frame.routine.variables[slot];
        if (
            storage.suspended &&
            !storage.addressRequired &&
            previous.mode === "in " &&
            (previous.type.block || previous.type.view || !previous.type.listForm.isEmpty())
        ) {
            let descriptor = new Variable(previous.type, "", previous.scope);
            descriptor.name = previous.name;
            descriptor.localStorage = false;
            frame.routine.variables[slot] = descriptor;
        }
    }
    const value = writeUse(frame, source, loop.source);
    return finishValue(frame, source, loop.source.handoff, value, "");
}

export function implicitLeave(frame: mut<Frame>, source: Source, event: Event): void {
    if (!event.reachable) {
        return;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const outcome: borrow<Outcome | null> = event.at(group.representative).left;
        handled(frame, event, group, signalLeft, outcome);
        if (is<Path>(outcome)) {
            const block = frame.routine.child();
            frame.routine.enter(block);
            depart(frame, source, outcome.transfer);
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), block);
        }
    }
}

function closes(work: Work, slot: uint32): boolean {
    if (is<ReleaseStorage>(work)) {
        return work.binding.position === slot;
    }
    if (is<EndValue>(work)) {
        const root = work.value.root;
        return is<BindingRef>(root) && root.position === slot;
    }
    return false;
}

// A return, throw or finalizer can still own the close even when the
// common loop exit has no residual work. GetEnumerator takes the cursor.
function selectedClose(source: Source, saved: BindingRef | null): boolean {
    if (saved === null) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(source.cleanup.regions); i += 1) {
        const region = rowAt(source.cleanup.regions, i);
        if (region !== null && is<Ordered>(region.form)) {
            const ends: borrow<List<OrderedEnd>> = region.form.ends;
            for (let j: uint32 = 0; j < rowCount(ends); j += 1) {
                if (closes(rowAt(ends, j).work, saved.position)) {
                    return true;
                }
            }
        }
    }
    for (let i: uint32 = 0; i < rowCount(source.cleanup.generals); i += 1) {
        const steps: borrow<List<Step>> = rowAt(source.cleanup.generals, i).steps;
        for (let j: uint32 = 0; j < rowCount(steps); j += 1) {
            const step = rowAt(steps, j);
            if (is<Action>(step) && closes(step.work, saved.position)) {
                return true;
            }
        }
    }
    return false;
}

export function nativeRequest(source: Source, loop: Traversal<Use, Suspension, ItemDelivery>): boolean {
    if (
        requestWork(source, eventAt(source.body, loop.request)) ||
        requestWork(source, eventAt(source.body, loop.exhausted)) ||
        requestWork(source, eventAt(source.body, loop.onBreak))
    ) {
        return false;
    }
    const waiting: borrow<Suspension | null> = loop.waiting;
    return (
        waiting === null ||
        (rowCount(waiting.cases) === 0 &&
            !requestWork(source, eventAt(source.body, waiting.resume)) &&
            !requestWork(source, eventAt(source.body, waiting.pending)))
    );
}

function requestWork(source: Source, event: Event): boolean {
    if (!event.reachable) {
        return false;
    }
    const groups = source.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const row = event.at(rowAt(groups, i).representative);
        const done: borrow<Outcome | null> = row.completed;
        const empty: borrow<Outcome | null> = row.exhausted;
        const fault: borrow<Outcome | null> = row.failed;
        const left: borrow<Outcome | null> = row.left;
        if (
            (is<Path>(done) && !is<Arrive>(source.cleanup.first(done.transfer.entry))) ||
            (is<Path>(empty) && !is<Arrive>(source.cleanup.first(empty.transfer.entry))) ||
            (is<Path>(fault) && !is<Arrive>(source.cleanup.first(fault.transfer.entry))) ||
            (is<Path>(left) && !is<Arrive>(source.cleanup.first(left.transfer.entry)))
        ) {
            return true;
        }
    }
    return false;
}

export function cursorItem(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    result: uint32,
): uint32 {
    const item = source.body.binding(loop.item);
    const previous = frame.type;
    const type = frame.routine.variables[frame.homes.local(loop.item)].type;
    if (
        retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), item.storage) &&
        !frame.routine.variables[frame.homes.local(loop.item)].mode.isEmpty() &&
        frame.routine.expressionTypes[result].unionLoan
    ) {
        const spelling = type.indirect ? "global::Tsonic.Runtime.Owner" : type.keyword;
        frame.type = type;
        frame.type.address = true;
        const descriptor = frame.add(loanPlace(result, spelling));
        frame.type = previous;
        return descriptor;
    }
    const payload = armOf(frame, source, result, item.type);
    const access = loop.deliver.access;
    let value = payload;
    if (type.storage()) {
        if (is<MoveValue>(access)) {
            value = hasEnd(source.layout.shapes, item.type) ? taken(frame, type, payload) : payload;
        } else if (is<CopyValue>(access) && type.copyMethod()) {
            value = copied(frame, type, payload);
        }
    }
    frame.type = previous;
    return value;
}

export function appendTail(frame: mut<Frame>, source: Source, base: uint32, home: BindingRef, first: uint32): void {
    const receiver = frame.add(new Reference(frame.homes.local(home)));
    const element = source.program.types.argument(source.body.binding(home).type, 0);
    const cursor = frame.temporary(new Type("uint"), indexRole.names(null));
    const outer = frame.type;
    frame.type = frame.routine.variables[cursor].type;
    const start = frame.add(new Syntax([`${first}U`], []));
    const index = frame.add(new Reference(cursor));
    frame.type = outer;
    const length = extentOf(frame, base);
    const test = frame.add(new Syntax(["", " < ", ""], [index, length]));
    const step = frame.add(new Syntax(["", "++"], [index]));
    const block = frame.routine.child();
    frame.routine.enter(block);
    const value = elementOf(frame, source, base, new ElementUse(index, element, true, true));
    const append = frame.add(new Syntax(["", ".Add(", ")"], [receiver, value]));
    frame.emit(new Evaluate(append));
    frame.routine.leave();
    const begin = frame.routine.record(new Declare(cursor, start, false), frame.line);
    const next = frame.routine.record(new Evaluate(step), frame.line);
    frame.emit(new For(begin, test, next, block));
}

export function collectTail(frame: mut<Frame>, source: Source, base: uint32, rest: BindingRef, first: uint32): void {
    const home = frame.homes.local(rest);
    const type = frame.routine.variables[home].type;
    const from = frame.routine.expressionTypes[base];
    if (!from.partAfter(false).isEmpty() && type.listForm.isEmpty()) {
        const empty = frame.add(new Syntax(["default"], []));
        frame.emit(new Declare(home, empty, false));
        appendTail(frame, source, base, rest, first);
        return;
    }
    if (type.listForm.isEmpty() && from.block && from.listForm.isEmpty()) {
        const empty = frame.add(new Syntax(["default"], []));
        frame.emit(new Declare(home, empty, false));
        const receiver = frame.add(new Reference(home));
        const action = frame.add(new Syntax(["", ".Range(ref ", `, ${first}U, uint.MaxValue)`], [receiver, base]));
        frame.emit(new Evaluate(action));
        return;
    }
    const span =
        from.listForm === "list"
            ? frame.add(new Syntax(["global::System.Runtime.InteropServices.CollectionsMarshal.AsSpan(", ")"], [base]))
            : enumerate(frame, base);
    const before = type.listForm.isEmpty() ? type.keyword + ".Adopt(" : "[.. ";
    const after = type.listForm.isEmpty() ? ".ToArray())" : "]";
    const result = frame.add(new Syntax([before, `[${first}..]${after}`], [span]));
    frame.emit(new Declare(home, result, false));
}

export function testInBody(frame: mut<Frame>, block: uint32, test: uint32, stop: uint32): void {
    frame.routine.appendPrefix(block);
    const exit = frame.routine.child();
    frame.routine.enter(exit);
    frame.routine.appendPrefix(stop);
    frame.emit(new Break(""));
    frame.routine.leave();
    const failed = frame.add(new Negated(new Child(test)));
    frame.emit(new If(failed, exit, null));
}

// The number that the loop declares and its step assigns can stand in the header.
// A statement that C# admits between the semicolons of a for loop, without a comment of its own.
export function headerPart(frame: Frame, position: uint32): boolean {
    return frame.routine.components.contains(position) && !frame.routine.statementNotes.containsKey(position);
}

export function headerLocal(frame: Frame, source: Source, node: Loop<Use>): uint32 | null {
    const initial = node.initial;
    const step = node.step;
    if (initial === null || step === null || node.testAfterBody) {
        return null;
    }
    const start: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(initial).kind;
    const change: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(step).kind;
    if (!is<SelectedDeclare<Use>>(start) || start.initial === null) {
        return null;
    }
    if (!is<Update<Use> | Store<Use>>(change) || (is<Store<Use>>(change) && change.condition !== null)) {
        return null;
    }
    const place: borrow<Location | null> = source.body.place(change.place);
    if (
        place === null ||
        !is<BindingRef>(place.root) ||
        place.root.position !== start.binding.position ||
        rowCount(place.path) !== 0
    ) {
        return null;
    }
    const home = frame.homes.local(start.binding);
    const local = frame.routine.variables[home];
    return local.type.scalar &&
        !local.conditional &&
        !local.captured &&
        local.mode.isEmpty() &&
        local.backing.isEmpty() &&
        !frame.predeclared.contains(home)
        ? home
        : null;
}

export function scalarStep(frame: mut<Frame>, source: Source, use: Use, collection: uint32, item: uint32): uint32 {
    const names = source.body.expression(use.expression).names;
    const text = frame.hold(collection, "", names);
    const offset = frame.temporary(new Type("uint"), indexRole.names(names));
    const zero = frame.add(new Syntax(["0U"], []));
    frame.emit(new Declare(offset, zero, false));
    const index = frame.add(new Reference(offset));
    const current = frame.add(new Reference(item));
    let step = new Syntax([".TryNextScalar(", ", ref ", ", out var ", ")"], [text, index, current]);
    step.qualifier = "global::Tsonic.Runtime.StringScalars";
    return frame.add(move(step));
}

export function forEachSource(
    frame: Frame,
    source: Source,
    node: Traversal<Use, Suspension, ItemDelivery>,
    span: boolean,
): boolean {
    const item = frame.homes.local(node.item);
    const protocol: borrow<Protocol<Use>> = node.protocol;
    const element = source.body.binding(node.item);
    const liveSpan = is<Elements>(protocol) && span && source.body.canSuspend;
    // A synchronous consumed cursor transfers its only claim to the
    // enumerator. Collection loops instead need a stable source.
    const consumes =
        is<Producer>(protocol) &&
        node.source.mode.owned() &&
        node.waiting === null &&
        node.close === null &&
        !source.body.canSuspend &&
        !element.storage.captured &&
        !selectedClose(source, node.source.save);
    const each =
        (is<Producer>(protocol) ? consumes : node.deliver.sourceUnchanged) &&
        !element.mutable &&
        nativeRequest(source, node) &&
        !liveSpan &&
        !element.storage.addressRequired &&
        !element.storage.escapes &&
        (frame.routine.variables[item].mode.isEmpty() ||
            !retainedLoan(source.layout.shapes.table.routines.definition(source.body.number), element.storage)) &&
        !element.mode.mutable() &&
        ((is<Elements>(protocol) && protocol.index === null) || is<Producer>(protocol));
    return each;
}

// Asks the cursor for the next item and leaves the loop without one.
export function nextOfCursor(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
): void {
    const advance = request(frame, source, loop, cursor);
    const result = frame.once(advance, "", frame.names);
    const empty = presence(frame, result, false);
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    if (is<Cursor<Use>>(protocol) && protocol.advance.decision !== null) {
        completeAt(frame, source, protocol.advance.decision);
    }
    exhaust(frame, source, loop);
    frame.emit(new Break(""));
    frame.routine.leave();
    frame.emit(new If(empty, stop, null));
    completeAt(frame, source, loop.request);
    const value = cursorItem(frame, source, loop, result);
    deliver(frame, source, loop, value);
}

// Asks the generator for the next item and leaves the loop without one.
export function nextOfProducer(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    producer: uint32,
): void {
    const protocol: borrow<Protocol<Use>> = loop.protocol;
    const more = request(frame, source, loop, producer);
    const stop = frame.routine.child();
    frame.routine.enter(stop);
    exhaust(frame, source, loop);
    frame.emit(new Break(""));
    frame.routine.leave();
    const missing = frame.add(new Negated(new Child(more)));
    frame.emit(new If(missing, stop, null));
    completeAt(frame, source, loop.request);
    if (is<Producer>(protocol) && loop.waiting === null) {
        completeAt(frame, source, loop.deliver.point);
    } else {
        const value = frame.add(new Syntax(["", ".Current"], [producer]));
        deliver(frame, source, loop, value);
    }
}

// The loop ends its cursor or generator on every way out.
export function closeAfter(
    frame: mut<Frame>,
    source: Source,
    loop: Traversal<Use, Suspension, ItemDelivery>,
    cursor: uint32,
    scope: uint32,
): void {
    const finalizer = frame.routine.child();
    frame.routine.enter(finalizer);
    close(frame, source, loop, cursor);
    frame.routine.leave();
    frame.protect(scope, finalizer);
}
