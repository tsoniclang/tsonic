import { closePaused } from "../suspension/close.js";
import { signalFailed, signalReplacement, writtenSignal, nativeSignal } from "@program/targets/control/bodies";
import type { Selection } from "@program/targets/control/select";
import type { Fault } from "@types/domains/operators";
import { BoundCheck, MeasuredLength, Proven, TestOnly } from "@program/targets/control/events";
import { extentOf } from "../values/array.js";
import { finishValue, measured, checkBound } from "./places.js";
import { CallSignature } from "@core/storage/signature";
import { Syntax } from "../../tree/expression.js";
import { failAt, completeAt, enterCleanup, ContentCall } from "../cleanup/entries.js";
import { Arrive } from "@program/targets/control/cleanup";
import { Path, type Event } from "@program/targets/control/events";
import { Try, Assign, Declare, Evaluate, Raise } from "../../tree/statement.js";
import { Reference } from "../../tree/expression.js";
import { emitGroup } from "../frame/events.js";
import { resultType } from "../../layout/loan.js";
import { BindingRef } from "@core/bodies/structure";
import type { Target } from "@program/targets/control/bodies";
import { Id } from "@base/identity/id";
import type { InstanceKey, ExternalKey, ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { DispatchSlot } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import { eventAt, nativeAt } from "../frame/events.js";
import { mode } from "../frame/bindings.js";
import { Invoke, Child } from "../../tree/expression.js";
import { emitMachine } from "./machine.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Read, type Call, type ExpressionKind } from "@core/bodies/expressions";
import { type Invocation, Forward, Submissions, Callable, Host } from "@program/targets/control/bodies";
import { type Use, Suspension } from "@program/targets/control/events";

export function handoff(frame: mut<Frame>, source: Source, call: Call<Use, Invocation>, values: uint32[]): void {
    const bounds = call.bounds;
    if (bounds !== null) {
        const event = eventAt(source.body, bounds);
        const check: borrow<BoundCheck | Fault | null> = event.check;
        if (is<BoundCheck>(check) && !is<Proven>(check.policy) && (source.layout.test || !is<TestOnly>(check.policy))) {
            const length = is<MeasuredLength>(check.length)
                ? measured(frame, source, check.length, values[0])
                : extentOf(frame, values[0]);
            checkBound(frame, source, event, values[1], length);
        } else {
            nativeAt(frame, source, event, signalFailed);
        }
    }
    completeAt(frame, source, call.handoff);
}

export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    values: uint32[],
    kernel: Forward | Submissions | null,
): uint32 {
    const invocation: borrow<Invocation> = call.target;
    const target: borrow<Target> = invocation.target;
    const event = eventAt(source.body, call.invoke);
    if (is<MachineTarget>(target)) {
        const machine = emitMachine(frame, source, call, values, event);
        const result = protectedValue(frame, source, event, machine, "");
        return finishValue(frame, source, call.invoke, result, "");
    }
    if (is<Submissions>(kernel)) {
        throw new Error("Device submission survived C# selection");
    }
    let code = new Invoke(0, invocation.requiresExecutor);
    let first: uint32 = 0;
    if (is<Forward>(kernel)) {
        code.method = kernel.number;
    } else if (is<Id<ExternalKey>>(target)) {
        code.native = true;
        code.method = target.position;
    } else if (is<Id<InstanceKey>>(target)) {
        code.method = source.layout.shapes.selected.facts.bodies.instance(target);
    } else if (is<Id<ClosureKey>>(target)) {
        code.method = source.layout.shapes.selected.facts.bodies.closure(target);
    } else if (is<DispatchSlot>(target)) {
        const receiver: borrow<Use | null> = call.receiver;
        if (receiver === null) {
            throw new Error("No receiver for selected dispatch");
        }
        code.method = source.body.expression(receiver.expression).type.position;
        code.slot = target.position;
        code.direct = false;
    } else {
        bindCallable(frame, source, call, code, values[0]);
        first = 1;
    }
    code.retainsTask = invocation.retainsTask;
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        const value = values[first];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        code.modes.push(
            type.address ||
                type.view ||
                is<DispatchSlot>(target) ||
                (receiver.mode.read() &&
                    !type.interior &&
                    (receiver.place === null ||
                        type.scalar ||
                        type.borrowed ||
                        type.union ||
                        type.keyword === "global::Tsonic.Runtime.Binding"))
                ? ""
                : mode(receiver.mode, type.interior),
        );
        first += 1;
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        const value = values[first + i];
        const type = frame.routine.expressionTypes[value];
        code.arguments.push(new Child(value));
        code.modes.push(
            type.address || type.view || (use.mode.read() && (!type.interior || type.union))
                ? ""
                : mode(use.mode, type.interior),
        );
    }
    const signature = invocation.signature;
    if (is<CallSignature>(signature) && is<Id<ExternalKey>>(target)) {
        frame.type = resultType(frame.type, signature.content.read(), signature.content.owned(), true);
    } else if (is<CallSignature>(signature) && signature.content.read() && frame.type.union) {
        frame.type = resultType(frame.type, true, false, false);
    }
    const value = frame.add(move(code));
    const type = frame.routine.expressionTypes[value];
    let reference = "";
    if (
        is<CallSignature>(signature) &&
        is<Id<InstanceKey> | Id<ClosureKey>>(target) &&
        !type.view &&
        type.keyword !== "global::Tsonic.Runtime.UnionLoan" &&
        !signature.content.owned()
    ) {
        if (signature.content.mutable() || type.interior) {
            reference = "ref ";
        } else if (!type.scalar && !type.union && type.keyword !== "global::Tsonic.Runtime.Binding") {
            reference = "in ";
        }
    }
    const result = protectedValue(frame, source, event, value, reference);
    const ready = finishValue(frame, source, call.invoke, result, reference);
    if (is<Id<ExternalKey>>(target) && type.address && !frame.storedResult) {
        frame.type = type;
        frame.type.address = false;
        return frame.add(new Syntax(["", ".Value"], [ready]));
    }
    return ready;
}

export function protectedValue(
    frame: mut<Frame>,
    source: Source,
    operation: Event | Suspension,
    call: uint32,
    reference: string,
): uint32 {
    const event: borrow<Event> = is<Suspension>(operation) ? eventAt(source.body, operation.point) : operation;
    if (!event.reachable) {
        return call;
    }
    nativeAt(frame, source, event, signalFailed);
    const groups = source.cleanup.nativeGroups(event);
    let replacement = false;
    let fails = false;
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const choices = event.at(rowAt(groups, i).representative);
        const contents = choices.replacement;
        if (contents !== null) {
            if (is<Arrive>(source.cleanup.first(contents))) {
                frame.emission.handle(event, rowAt(groups, i), signalReplacement, nativeSignal);
            } else {
                replacement = true;
            }
        }
        if (is<Path>(choices.failed)) {
            fails = true;
        }
    }
    if (replacement) {
        for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
            const group = rowAt(groups, i);
            const contents = event.at(group.representative).replacement;
            const arm = frame.routine.child();
            frame.routine.enter(arm);
            if (contents !== null && !is<Arrive>(source.cleanup.first(contents))) {
                enterCleanup(frame, source, contents, new ContentCall(call));
                frame.emission.handle(event, group, signalReplacement, writtenSignal);
            } else {
                frame.emit(new Evaluate(call));
                frame.performed = call;
            }
            frame.routine.leave();
            emitGroup(frame, event, group, rowCount(groups), arm);
        }
        return call;
    }
    const closing = is<Suspension>(operation) ? closePaused(frame, source, operation) : null;
    let handler: uint32 | null = null;
    if (fails) {
        const block = frame.routine.child();
        frame.routine.enter(block);
        failAt(frame, source, event);
        if (frame.routine.blocks[block].nodes.len() !== 0) {
            frame.emit(new Raise(null));
            handler = block;
        }
        frame.routine.leave();
    }
    if (handler === null && closing === null) {
        return call;
    }
    const body = frame.routine.child();
    const type = frame.routine.expressionTypes[call];
    let result = call;
    if (type.keyword === "void") {
        frame.routine.enter(body);
        frame.emit(new Evaluate(call));
        frame.performed = call;
    } else if (!reference.isEmpty()) {
        const reserve = frame.temporary(type, "storage");
        const initial = frame.add(new Syntax(["default"], []));
        frame.emit(new Declare(reserve, initial, false));
        const slot = frame.add(new Reference(reserve));
        result = frame.hold(slot, reference);
        frame.routine.enter(body);
        frame.emit(new Assign(result, call, "= ref"));
    } else {
        const target = frame.temporary(type, "value");
        frame.emit(new Declare(target, null, false));
        result = frame.add(new Reference(target));
        frame.routine.enter(body);
        frame.emit(new Assign(result, call, "="));
    }
    frame.routine.leave();
    let guarded = new Try(body, null, handler, null);
    guarded.closing = closing;
    frame.emit(move(guarded));
    return result;
}

function bindCallable(
    frame: Frame,
    source: Source,
    call: Call<Use, Invocation>,
    code: mut<Invoke>,
    argument: uint32,
): void {
    const callee: borrow<Use | null> = call.callee;
    if (callee === null) {
        throw new Error("A callable invocation requires a callee");
    }
    const expression = source.body.expression(callee.expression);
    const node: borrow<ExpressionKind<Use, Invocation, Suspension>> = expression.kind;
    const root = is<Read>(node) ? node.root : null;
    if (is<BindingRef>(root) && source.body.binding(root).storage.directCallOnly) {
        const local = frame.homes.functions.get(root.position);
        if (local !== null) {
            code.method = local;
            code.lexical = true;
            return;
        }
        const target: borrow<Target> = call.target.target;
        const known = is<Callable>(target) ? target.known : null;
        if (is<Id<ClosureKey>>(known)) {
            const selected: borrow<Selection> = source.layout.shapes.selected;
            code.method = selected.facts.bodies.closure(known);
            if (rowCount(selected.body(code.method, new Host()).signature.captures) !== 0) {
                code.callee = new Child(argument);
            }
            return;
        }
    }
    code.callee = new Child(argument);
    code.direct = false;
    code.method = expression.type.position;
}
