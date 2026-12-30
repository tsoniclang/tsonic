import { Impossible, type Outcome, Path, type Suspension, type Resumption } from "@program/targets/control/events";
import { handled } from "../frame/signals.js";
import {
    Task,
    signalClosed,
    signalFailed,
    nativeSignal,
    writtenSignal,
    impossibleSignal,
} from "@program/targets/control/bodies";
import { concreteField, ActiveRow, type Frame } from "../frame/frame.js";
import {
    runtimeBase,
    runtimeAsks,
    runtimeWaits,
    runtimeArrived,
    runtimeReadyTask,
    runtimeFailedTask,
    runtimeReceived,
    runtimeStepitem,
    runtimeStepwaits,
    runtimeStepends,
} from "../../runtime/catalog.js";
import type { Block } from "../../tree/block.js";
import { operatorOr, operatorGreater, operatorLessEqual, operatorEqual, operatorAnd } from "../../tree/operator.js";
import { runtimeCalls, runtimeCall2, runtimeCall3, applied2 } from "../adapters/apply.js";
import { stepFrames, closeFrames } from "../types/frames.js";
import {
    method0,
    truth,
    invoke,
    binary,
    integer,
    invoke3,
    member,
    method1,
    reference,
    type ExpressionId,
    negated,
} from "../frame/expression.js";
import { absent } from "../../tree/literal.js";
import { driverClose, closePaused, closeUnopened } from "./close.js";
import { type Expression, Specialize, receiver } from "../../tree/expression.js";
import { IdList } from "@base/identity/list";
import type { Type } from "../../tree/type.js";
import { passThrough, complete, onFailure } from "../statements/exits.js";
import type { Reading } from "../frame/source.js";
import { ExpressionRef } from "@core/bodies/structure";
import { Error, is, type uint32, type borrow, type mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { Assign, Return, Evaluate, If, Protect, Variable, type Statement } from "../../tree/statement.js";
import { Binding } from "../../tree/binding.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { valueType } from "../types/typing.js";
import type { Id } from "@base/identity/id";
import { kindNever, kindVoid } from "@types/domains/domains";

export function suspend(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const next = frame.destination(wait.resume, active.context);
    const state = headField(frame, "state");
    const label = integer(frame.link.tree, next);
    frame.statement(new Assign(state, label));
    complete(reading, frame, wait.pending);
    const name = frame.link.runtime(active.offer === null ? runtimeStepwaits : runtimeStepitem);
    const signal = reference(frame.link.tree, name);
    frame.statement(new Return(signal));
}

function resume(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const outer = frame.context;
    frame.context = new ActiveRow(wait.point, active.context);
    complete(reading, frame, wait.resume);
    frame.context = outer;
}

function baseField(frame: mut<Frame>, field: string): ExpressionId {
    const self = frame.link.tree.addExpression(receiver);
    const base = member(frame.link.tree, self, "base");
    return member(frame.link.tree, base, field);
}
function headField(frame: mut<Frame>, field: string): ExpressionId {
    const head = baseField(frame, "head");
    return member(frame.link.tree, head, field);
}
export function initialClose(reading: Reading, frame: mut<Frame>, initial: Suspension): void {
    const closing = headField(frame, "closing");
    frame.begin();
    closeUnopened(reading, frame, initial);
    const close = frame.end();
    const opening = atEntry(frame);
    const unopened = binary(frame.link.tree, operatorAnd, closing, opening);
    frame.statement(new If(unopened, close, null));
}
function enterResume(reading: Reading, frame: mut<Frame>, wait: Suspension, active: Resumption): void {
    const state = headField(frame, "state");
    const zero = integer(frame.link.tree, 0);
    frame.statement(new Assign(state, zero));
    const closing = headField(frame, "closing");
    frame.begin();
    closePaused(reading, frame, wait, active);
    const close = frame.end();
    frame.statement(new If(closing, close, null));
}
export function activeCase(frame: Frame, wait: Suspension): borrow<Resumption, wait> {
    const event = eventAt(frame.body, wait.point);
    const selected = frame.contextAt(event);
    for (let i: uint32 = 0; i < rowCount(wait.cases); i += 1) {
        const arm = rowAt(wait.cases, i);
        if (arm.context === selected) {
            return arm;
        }
    }
    throw new Error("No delivery in the selected suspension context");
}
export function awaitTask(
    reading: Reading,
    frame: mut<Frame>,
    wait: Suspension,
    task: ExpressionId,
): ExpressionId | null {
    const active = activeCase(frame, wait);
    const state = headField(frame, "state");
    const loop = frame.loop;
    if (loop === null) {
        throw new Error("No executor for a selected wait");
    }
    const name = frame.link.common(closeFrames);
    const dispatch = reference(frame.link.tree, name);
    const label = frame.destination(wait.resume, active.context);
    const number = integer(frame.link.tree, label);
    const head = baseField(frame, "head");
    let inputs = new IdList<Expression>();
    inputs.append(head);
    inputs.append(number);
    inputs.append(loop);
    inputs.append(dispatch);
    const direct = driverClose(reading, frame, wait, active);
    if (!direct) {
        inputs.append(truth(frame.link.tree, true));
    }
    const attach = member(frame.link.tree, task, "attach");
    const pending = invoke(frame.link.tree, attach, inputs);
    frame.begin();
    complete(reading, frame, wait.pending);
    const signalName = frame.link.runtime(runtimeStepwaits);
    const signal = reference(frame.link.tree, signalName);
    frame.statement(new Return(signal));
    const pause = frame.end();
    frame.statement(new If(pending, pause, null));
    frame.segment(state, label);
    if (!direct) {
        enterResume(reading, frame, wait, active);
    } else {
        const paused = eventAt(reading.body, wait.point);
        frame.emission.handle(paused, active.context, signalClosed, nativeSignal);
    }
    const delivery = eventAt(reading.body, wait.resume);
    const node = wait.point.node;
    const type = is<ExpressionRef>(node)
        ? reading.body.expression(node).type
        : outcomesAt(delivery, frame.contextAt(delivery)).delivered;
    if (type === null) {
        throw new Error("Missing delivery type");
    }
    const kind = reading.program.types.kind(type);
    const nothing = kind.same(kindVoid) || kind.same(kindNever);
    const form = valueType(frame.link, type);
    const receiveBinding = frame.link.runtime(runtimeReceived);
    let types = new IdList<Type>();
    types.append(form);
    const run = frame.link.tree.types.run(types);
    const receive = frame.link.tree.addExpression(new Specialize(receiveBinding, run));
    const receiving = baseField(frame, "head");
    const received = invoke3(frame.link.tree, receive, receiving, loop, dispatch);
    const attempt = eventAt(reading.body, wait.point);
    const error: borrow<Outcome | null> = outcomesAt(attempt, active.context).failed;
    const completed: borrow<Outcome | null> = outcomesAt(delivery, frame.contextAt(delivery)).completed;
    if (error !== null) {
        const how = is<Impossible>(error)
            ? impossibleSignal
            : is<Path>(error) && !passThrough(reading, frame, error.transfer)
              ? writtenSignal
              : nativeSignal;
        handled(reading, frame, attempt, signalFailed, how);
    }
    if (
        (error === null || !is<Path>(error) || passThrough(reading, frame, error.transfer)) &&
        (completed === null || !is<Path>(completed))
    ) {
        resume(reading, frame, wait, active);
        if (nothing) {
            frame.statement(new Evaluate(received, true));
            return null;
        }
        return received;
    }
    const value = nothing ? null : resultVariable(frame, form);
    let delivering: Statement = new Evaluate(received, true);
    if (value !== null) {
        delivering = new Assign(value, received);
    }
    if (error !== null && is<Path>(error) && !passThrough(reading, frame, error.transfer)) {
        frame.begin();
        frame.statement(delivering);
        const body = frame.end();
        const handler = onFailure(reading, frame, error.transfer, null);
        frame.statement(new Protect(body, handler, null));
    } else {
        frame.statement(delivering);
    }
    resume(reading, frame, wait, active);
    return value;
}

function resultVariable(frame: mut<Frame>, form: Id<Type>): ExpressionId {
    const name = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Variable(name, form, null));
    return reference(frame.link.tree, name);
}
export function offer(reading: Reading, frame: mut<Frame>, wait: Suspension, item: ExpressionId): void {
    const active = activeCase(frame, wait);
    const state = headField(frame, "state");
    const label = frame.destination(wait.resume, active.context);
    const base = concreteBase(frame);
    const result = member(frame.link.tree, base, "value");
    const given = method1(frame.link.tree, result, "fill", item);
    frame.statement(new Evaluate(given, true));
    suspend(reading, frame, wait, active);
    frame.segment(state, label);
    enterResume(reading, frame, wait, active);
    resume(reading, frame, wait, active);
}
// The base of this frame with the type of its result, also where the frame has origins of its own.
function concreteBase(frame: mut<Frame>): ExpressionId {
    const self = frame.link.tree.addExpression(receiver);
    const field = member(frame.link.tree, self, "base");
    const inner = frame.link.program.types.argument(frame.body.signature.result.type, 0);
    const value = valueType(frame.link, inner);
    const binding = frame.link.runtime(runtimeBase);
    const form = frame.link.typeOf1(binding, value);
    return concreteField(frame.link, form, field);
}

export function finishStep(frame: mut<Frame>, item: ExpressionId | null, closing: boolean): void {
    if (!closing && is<Task>(frame.body.form)) {
        const result = item ?? frame.link.tree.addExpression(absent);
        const base = concreteBase(frame);
        const finish = method1(frame.link.tree, base, "completed", result);
        frame.statement(new Return(finish));
        return;
    }
    const binding = frame.link.runtime(runtimeStepends);
    const signal = reference(frame.link.tree, binding);
    frame.statement(new Return(signal));
}

export function freshPrefix(frame: mut<Frame>): void {
    if (frame.body.canSuspend) {
        const state = headField(frame, "state");
        frame.segment(state, 0);
    }
}

export function atEntry(frame: mut<Frame>): ExpressionId {
    const state = headField(frame, "state");
    const zero = integer(frame.link.tree, 0);
    return binary(frame.link.tree, operatorEqual, state, zero);
}

export function eagerAnswer(frame: mut<Frame>, result: ExpressionId | null, failed: boolean): ExpressionId {
    const type = frame.link.program.types.argument(frame.body.signature.result.type, 0);
    const form = valueType(frame.link, type);
    const number = integer(frame.link.tree, frame.link.names.frames.number(frame.body.number, null));
    const value = result ?? frame.link.tree.addExpression(absent);
    return applied2(frame.link, failed ? runtimeFailedTask : runtimeReadyTask, form, value, number);
}

export function awaitItem(reading: Reading, frame: mut<Frame>, wait: Suspension, sequence: ExpressionId): ExpressionId {
    const active = activeCase(frame, wait);
    const loop = frame.loop;
    if (loop === null) {
        throw new Error("No executor for a selected sequence request");
    }
    const head = baseField(frame, "head");
    const address = method0(frame.link.tree, sequence, "leave");
    const step = frame.link.common(stepFrames);
    const dispatch = reference(frame.link.tree, step);
    let inputs = new IdList<Expression>();
    inputs.append(head);
    inputs.append(address);
    inputs.append(loop);
    inputs.append(dispatch);
    const request = runtimeCalls(frame.link, runtimeAsks, inputs);
    frame.statement(new Evaluate(request, true));
    const label = frame.destination(wait.resume, active.context);
    const number = integer(frame.link.tree, label);
    const pending = runtimeCall2(frame.link, runtimeWaits, head, number);
    frame.begin();
    complete(reading, frame, wait.pending);
    const waits = frame.link.runtime(runtimeStepwaits);
    const signal = reference(frame.link.tree, waits);
    frame.statement(new Return(signal));
    const pause = frame.end();
    frame.statement(new If(pending, pause, null));
    const state = headField(frame, "state");
    frame.segment(state, label);
    enterResume(reading, frame, wait, active);
    const close = frame.link.common(closeFrames);
    const closer = reference(frame.link.tree, close);
    return runtimeCall3(frame.link, runtimeArrived, head, loop, closer);
}

export function returning(frame: mut<Frame>, before: uint32, after: uint32): ExpressionId {
    const state = headField(frame, "state");
    const last = integer(frame.link.tree, after);
    if (before + 1 === after) {
        return binary(frame.link.tree, operatorEqual, state, last);
    }
    const low = integer(frame.link.tree, before);
    const start = binary(frame.link.tree, operatorGreater, state, low);
    const end = binary(frame.link.tree, operatorLessEqual, state, last);
    return binary(frame.link.tree, operatorAnd, start, end);
}
export function childBlock(frame: mut<Frame>, before: uint32, body: Block): void {
    const after = frame.mark();
    if (before === after) {
        frame.include(body);
        return;
    }
    freshPrefix(frame);
    const fresh = atEntry(frame);
    const paused = returning(frame, before, after);
    const runs = binary(frame.link.tree, operatorOr, fresh, paused);
    frame.statement(new If(runs, body, null));
    frame.seal();
}

export function branch(frame: mut<Frame>, first: uint32, middle: uint32, arms: If): void {
    if (first === frame.mark()) {
        frame.statement(arms);
        return;
    }
    const choice = frame.choice(arms.test);
    let test = choice;
    if (first !== middle) {
        const resumeYes = returning(frame, first, middle);
        test = binary(frame.link.tree, operatorOr, resumeYes, choice);
    }
    frame.begin();
    frame.statement(new If(test, arms.yes, arms.no));
    const body = frame.end();
    childBlock(frame, first, body);
}

export function advanceStep(frame: mut<Frame>, before: uint32, first: ExpressionId, next: Block): void {
    let advance = negated(frame.link.tree, first);
    if (frame.body.canSuspend) {
        let active = atEntry(frame);
        const after = frame.mark();
        if (after !== before) {
            const pending = returning(frame, before, after);
            active = binary(frame.link.tree, operatorOr, active, pending);
        }
        advance = binary(frame.link.tree, operatorAnd, advance, active);
    }
    frame.statement(new If(advance, next, null));
    const clear = truth(frame.link.tree, false);
    frame.statement(new Assign(first, clear));
    if (frame.body.canSuspend) {
        frame.seal();
    }
}
