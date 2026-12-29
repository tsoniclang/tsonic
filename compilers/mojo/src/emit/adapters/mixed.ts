// Lowering §34.8. The executor owns every turn. These tables hold only
// typed values and a suspended owner's frame between calls from the loop.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type borrow, Error, type mut, type uint32 } from "@platform/core";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import { kindTask, kindVoid } from "@types/domains/domains";
import type { TypeId, TypeRow } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeKeep, runtimeStepends, runtimeUnreached } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, Subscript } from "../../tree/expression.js";
import { intrinsicBool, intrinsicOptional, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import {
    Assign,
    Evaluate,
    Handler,
    If,
    Protect,
    Raise,
    Return,
    type Statement,
    Variable,
} from "../../tree/statement.js";
import { conventionOwn, conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import { negated } from "../control/control.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke0,
    invoke1,
    invoke2,
    invoke3,
    load,
    member,
    method0,
    method1,
    method2,
    reference,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { ending } from "../releases/ending.js";
import { add } from "../releases/stepped.js";
import { callbackWithKey, driverNumber } from "../types/dispatch.js";
import { frameType, loopParameter, typeOf1, typeOf2, valueType } from "../types/typing.js";
import { writeWorkers } from "./publication.js";
import { executorState } from "./executor.js";
import {
    answerKey,
    answers,
    available,
    deliver,
    external,
    local,
    nextKey,
    optionalError,
    remember,
    remove,
    stopWait,
    subscription,
    taskType,
    waitType,
    watch,
} from "./subscription.js";

export function driven(link: Link, index: uint32): boolean {
    const row = link.names.frames.row(index);
    const driver = link.names.driver;
    if (driver !== null && driver.waiting && row.body === driver.main.position) {
        return false;
    }
    return link.names.functions.mixed && link.program.types.kind(row.result).same(kindTask);
}

export function adapterName(index: uint32): string {
    return concat("drive_task_", decimal(index));
}

export function inputsOf(
    link: mut<Link>,
    inputs: mut<IdList<Parameter>>,
    name: string,
    type: Id<Type>,
    owns: boolean,
): ExpressionId {
    const binding = link.tree.bindings.add(new Binding(name));
    const convention = owns ? conventionOwn : conventionRead;
    inputs.append(link.tree.parameters.add(new Parameter(convention, binding, type)));
    return reference(link.tree, binding);
}

export function routine(
    link: mut<Link>,
    name: string,
    inputs: IdList<Parameter>,
    body: IdList<Statement>,
    result: Id<Type>,
    fails: boolean,
): void {
    const parameters = link.tree.parameters.run(inputs);
    const error = fails ? link.runtimeType(runtimeFailure) : null;
    const block = link.tree.block(body);
    const action = new Routine(parameters, new Outcome(result, error), block, false, null);
    const binding = link.common(name);
    link.item(new FunctionItem(binding, action));
}

export function dictionary(
    link: mut<Link>,
    loop: ExpressionId,
    module: string,
    name: string,
    value: Id<Type>,
): ExpressionId {
    const slot = link.names.functions.state(module, name);
    const dict = link.library("std.collections", "Dict");
    const key = link.plain(intrinsicUInt64);
    const type = typeOf2(link, dict, key, value);
    return executorState(link, loop, slot, type);
}

export function put(
    link: mut<Link>,
    body: mut<IdList<Statement>>,
    table: ExpressionId,
    key: ExpressionId,
    value: ExpressionId,
): void {
    const target = link.tree.expressions.add(new Subscript(table, key));
    add(link, body, new Assign(target, value));
}

export function pop(link: mut<Link>, table: ExpressionId, key: ExpressionId, type: Id<Type>): ExpressionId {
    const name = typeValue(link.tree, type);
    const initial = invoke0(link.tree, name);
    return method2(link.tree, table, "pop", key, initial);
}

export function when(
    link: mut<Link>,
    body: mut<IdList<Statement>>,
    test: ExpressionId,
    inside: IdList<Statement>,
): void {
    const block = link.tree.block(inside);
    add(link, body, new If(test, block, null));
}

export function done(link: mut<Link>, body: mut<IdList<Statement>>, complete: boolean): void {
    const flag = truth(link.tree, complete);
    add(link, body, new Return(flag));
}

function storage(link: mut<Link>, result: TypeId): Id<Type> {
    const inside = link.program.types.argument(result, 0);
    const type = valueType(link, inside);
    const keep = link.runtime(runtimeKeep);
    return typeOf1(link, keep, type);
}

function values(link: mut<Link>, result: TypeId, loop: ExpressionId, type: Id<Type>): ExpressionId {
    return dictionary(link, loop, "@answer", decimal(result.position), type);
}

export function saveValue(
    link: mut<Link>,
    result: TypeId,
    loop: ExpressionId,
    key: ExpressionId,
    value: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const type = storage(link, result);
    const name = typeValue(link.tree, type);
    const initial = invoke0(link.tree, name);
    const record = local(link, body, "saved", initial);
    const fill = method1(link.tree, record, "fill", value);
    add(link, body, new Evaluate(fill, true));
    const table = values(link, result, loop, type);
    const moved = take(link.tree, record);
    put(link, body, table, key, moved);
}

export function takeValue(
    link: mut<Link>,
    result: TypeId,
    loop: ExpressionId,
    key: ExpressionId,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const type = storage(link, result);
    const table = values(link, result, loop, type);
    const removed = pop(link, table, key, type);
    const record = local(link, body, "saved", removed);
    const live = method0(link.tree, record, "there");
    const absent = negated(link.tree, live);
    let stop = new IdList<Statement>();
    const unreachable = link.runtime(runtimeUnreached);
    const named = reference(link.tree, unreachable);
    const fail = invoke0(link.tree, named);
    add(link, stop, new Evaluate(fail, true));
    when(link, body, absent, stop);
    return method0(link.tree, record, "take");
}

function discard(
    link: mut<Link>,
    result: TypeId,
    loop: ExpressionId,
    key: ExpressionId,
    kind: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const inner = link.program.types.argument(result, 0);
    if (link.program.types.kind(inner).same(kindVoid)) {
        return;
    }
    const tag = integer(link.tree, result.position + 1);
    const test = binary(link.tree, operatorEqual, kind, tag);
    let drop = new IdList<Statement>();
    const value = takeValue(link, result, loop, key, drop);
    const release = ending(link, inner, value, loop);
    add(link, drop, release);
    when(link, body, test, drop);
}

export function discardValue(
    link: mut<Link>,
    loop: ExpressionId,
    key: ExpressionId,
    kind: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    let seen = new IdList<TypeRow>();
    for (let i: uint32 = 0; i < link.names.frames.count(); i += 1) {
        if (driven(link, i)) {
            seen.append(link.names.frames.row(i).result);
        }
    }
    for (let i: uint32 = 0; i < link.names.functions.workers.count(); i += 1) {
        seen.append(link.names.functions.workers.at(i));
    }
    for (let i: uint32 = 0; i < seen.count(); i += 1) {
        const result = seen.at(i);
        let first = true;
        for (let j: uint32 = 0; j < i; j += 1) {
            if (seen.at(j).same(result)) {
                first = false;
            }
        }
        if (first) {
            discard(link, result, loop, key, kind, body);
        }
    }
}

export function enter(link: mut<Link>, loop: ExpressionId, key: ExpressionId, offset: uint32): ExpressionId {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("A coroutine needs the executor");
    }
    const poll = plan.resumeType;
    const close = plan.endType;
    const id = plan.enter;
    let args = new IdList<Expression>();
    const callee = external(link, loop, id, args);
    const resume = driverNumber(link, poll) + offset;
    const end = driverNumber(link, close) + offset;
    args.append(callbackWithKey(link, poll, resume, key));
    args.append(callbackWithKey(link, close, end, key));
    args.append(truth(link.tree, false));
    args.append(truth(link.tree, false));
    return invoke(link.tree, callee, args);
}

export function ownerForm(link: mut<Link>, form: Id<Type>): Id<Type> {
    const owner = link.library("std.memory", "OwnedPointer");
    return typeOf1(link, owner, form);
}

function parked(link: mut<Link>, loop: ExpressionId, index: uint32, type: Id<Type>): ExpressionId {
    const body = link.names.frames.row(index).body;
    return dictionary(link, loop, "@coroutine", decimal(body), type);
}

// Only this coroutine's own checked end can observe a parked owner.
// Move it out before calling anything that can initialize another slot.
function unpark(
    link: mut<Link>,
    loop: ExpressionId,
    index: uint32,
    key: ExpressionId,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const source = link.names.frames.row(index).body;
    const form = frameType(link, source);
    const owner = ownerForm(link, form);
    const type = typeOf1(link, intrinsicOptional, owner);
    const table = parked(link, loop, index, type);
    const saved = pop(link, table, key, type);
    const slot = local(link, body, "parked", saved);
    const empty = negated(link.tree, slot);
    let ended = new IdList<Statement>();
    done(link, ended, true);
    when(link, body, empty, ended);
    const entered = method0(link.tree, slot, "take");
    return local(link, body, "owner", entered);
}

function park(
    link: mut<Link>,
    loop: ExpressionId,
    index: uint32,
    key: ExpressionId,
    owner: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const source = link.names.frames.row(index).body;
    const form = frameType(link, source);
    const held = ownerForm(link, form);
    const type = typeOf1(link, intrinsicOptional, held);
    const table = parked(link, loop, index, type);
    const maker = typeValue(link.tree, type);
    const value = take(link.tree, owner);
    const saved = invoke1(link.tree, maker, value);
    put(link, body, table, key, saved);
}

function forwardFailure(link: mut<Link>, report: ExpressionId, body: mut<IdList<Statement>>): void {
    let fail = new IdList<Statement>();
    const failure = method0(link.tree, report, "take");
    add(link, fail, new Raise(failure));
    when(link, body, report, fail);
}

function drive(link: mut<Link>, index: uint32): void {
    const source = link.names.frames.row(index).body;
    const result = link.names.frames.row(index).result;
    const inner = link.program.types.argument(result, 0);
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const number = link.plain(intrinsicUInt64);
    const key = inputsOf(link, inputs, "key", number, false);
    const flag = link.plain(intrinsicBool);
    const closing = inputsOf(link, inputs, "closing", flag, false);
    const first = inputsOf(link, inputs, "initial", flag, false);
    let body = new IdList<Statement>();
    const owner = unpark(link, loop, index, key, body);
    const frame = load(link.tree, owner, null);
    const base = member(link.tree, frame, "base");
    const head = member(link.tree, base, "head");
    const end = member(link.tree, head, "closing");
    add(link, body, new Assign(end, closing));
    const report = member(link.tree, head, "failure");
    stopWait(link, loop, closing, frame, body);
    const error = optionalError(link);
    const failure = link.tree.bindings.add(new Binding("outcome"));
    const make = typeValue(link.tree, error);
    const empty = invoke0(link.tree, make);
    add(link, body, new Variable(failure, error, empty));
    const outcome = reference(link.tree, failure);
    let step = new IdList<Statement>();
    const run = link.layout.looped(source)
        ? method1(link.tree, frame, "step", loop)
        : method0(link.tree, frame, "step");
    const finished = link.runtime(runtimeStepends);
    const terminal = reference(link.tree, finished);
    const full = binary(link.tree, operatorEqual, run, terminal);
    let complete = new IdList<Statement>();
    forwardFailure(link, report, complete);
    let close = new IdList<Statement>();
    done(link, close, true);
    when(link, complete, closing, close);
    if (!link.program.types.kind(inner).same(kindVoid)) {
        const kept = member(link.tree, base, "value");
        const claim = method0(link.tree, kept, "take");
        saveValue(link, result, loop, key, claim, complete);
    }
    let pause = new IdList<Statement>();
    const again = negated(link.tree, first);
    let register = new IdList<Statement>();
    watch(link, loop, frame, register);
    if (register.count() !== 0) {
        when(link, pause, again, register);
    }
    park(link, loop, index, key, owner, pause);
    done(link, pause, false);
    const success = link.tree.block(complete);
    const pending = link.tree.block(pause);
    add(link, step, new If(full, success, pending));
    let failed = new IdList<Statement>();
    const binding = link.tree.bindings.add(new Binding("failure"));
    const problem = reference(link.tree, binding);
    const moved = take(link.tree, problem);
    let reject = new IdList<Statement>();
    add(link, reject, new Raise(moved));
    when(link, failed, closing, reject);
    const wrapped = invoke1(link.tree, make, moved);
    add(link, failed, new Assign(outcome, wrapped));
    const action = link.tree.block(step);
    const caught = link.tree.block(failed);
    add(link, body, new Protect(action, new Handler(binding, caught), null));
    const answer = take(link.tree, outcome);
    deliver(link, loop, key, answer, body);
    done(link, body, true);
    routine(link, adapterName(index), inputs, body, flag, true);
}

export function pollCall(
    link: mut<Link>,
    loop: ExpressionId,
    index: uint32,
    key: ExpressionId,
    closing: boolean,
    first: boolean,
): ExpressionId {
    const name = link.common(adapterName(index));
    const callee = reference(link.tree, name);
    let args = new IdList<Expression>();
    args.append(loop);
    args.append(key);
    args.append(truth(link.tree, closing));
    args.append(truth(link.tree, first));
    return invoke(link.tree, callee, args);
}

export function beginName(index: uint32): string {
    return concat("start_task_", decimal(index));
}

// Execute to the first unfinished wait before returning the handle.
// The checked call itself never throws. Failed admission closes the
// suspended frame and stores the surviving failure as this task's answer.
function start(link: mut<Link>, index: uint32): void {
    const source = link.names.frames.row(index).body;
    const result = link.names.frames.row(index).result;
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const form = frameType(link, source);
    const type = ownerForm(link, form);
    const owner = inputsOf(link, inputs, "frame", type, true);
    let body = new IdList<Statement>();
    const key = nextKey(link, loop, null, body);
    park(link, loop, index, key, owner, body);
    const zero = integer(link.tree, 0);
    const ready = subscription(link, key, zero, result.position + 1);
    let launch = new IdList<Statement>();
    const complete = pollCall(link, loop, index, key, false, true);
    let doneNow = new IdList<Statement>();
    add(link, doneNow, new Return(ready));
    when(link, launch, complete, doneNow);
    const admitted = enter(link, loop, key, index + 3);
    const ticket = local(link, launch, "ticket", admitted);
    const handle = subscription(link, key, ticket, result.position + 1);
    add(link, launch, new Return(handle));
    let failed = new IdList<Statement>();
    const error = link.tree.bindings.add(new Binding("error"));
    const report = reference(link.tree, error);
    let close = new IdList<Statement>();
    const end = pollCall(link, loop, index, key, true, false);
    add(link, close, new Evaluate(end, false));
    let replace = new IdList<Statement>();
    const newer = link.tree.bindings.add(new Binding("later"));
    const failure = reference(link.tree, newer);
    const moved = take(link.tree, failure);
    add(link, replace, new Assign(report, moved));
    const release = link.tree.block(close);
    const replacement = link.tree.block(replace);
    add(link, failed, new Protect(release, new Handler(newer, replacement), null));
    const table = answers(link, loop);
    const optional = optionalError(link);
    const make = typeValue(link.tree, optional);
    const last = take(link.tree, report);
    const answer = invoke1(link.tree, make, last);
    put(link, failed, table, key, answer);
    add(link, failed, new Return(ready));
    const call = link.tree.block(launch);
    const rejected = link.tree.block(failed);
    add(link, body, new Protect(call, new Handler(error, rejected), null));
    const task = taskType(link);
    routine(link, beginName(index), inputs, body, task, false);
}

function backgroundTable(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const type = waitType(link);
    return dictionary(link, loop, "@suspend", "background", type);
}

export function backgroundTask(link: mut<Link>, loop: ExpressionId, task: ExpressionId): ExpressionId {
    const name = link.common("background_task");
    const callee = reference(link.tree, name);
    return invoke2(link.tree, callee, loop, task);
}

// Unlike the explicit stop-right operation, a checked Background has no
// synchronous failure edge. Offer admission failures on this thread.
export function transferBackground(link: mut<Link>, loop: ExpressionId, task: ExpressionId): Statement {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("Missing background executor");
    }
    const id = plan.uncaught;
    let body = new IdList<Statement>();
    const submit = backgroundTask(link, loop, task);
    add(link, body, new Evaluate(submit, false));
    const error = link.tree.bindings.add(new Binding("admission_error"));
    let failed = new IdList<Statement>();
    const report = reference(link.tree, error);
    const moved = take(link.tree, report);
    let args = new IdList<Expression>();
    const offer = external(link, loop, id, args);
    args.append(moved);
    const call = invoke(link.tree, offer, args);
    add(link, failed, new Evaluate(call, true));
    const action = link.tree.block(body);
    const caught = link.tree.block(failed);
    return new Protect(action, new Handler(error, caught), null);
}

function writeBackground(link: mut<Link>): void {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const type = taskType(link);
    const task = inputsOf(link, inputs, "task", type, true);
    let body = new IdList<Statement>();
    const at = member(link.tree, task, answerKey);
    const key = local(link, body, "key", at);
    const ticket = link.tree.bindings.add(new Binding("ticket"));
    const number = link.plain(intrinsicUInt64);
    add(link, body, new Variable(ticket, number, null));
    const value = reference(link.tree, ticket);
    let launch = new IdList<Statement>();
    const entry = enter(link, loop, key, 2);
    add(link, launch, new Assign(value, entry));
    const error = link.tree.bindings.add(new Binding("failure"));
    let failed = new IdList<Statement>();
    const claim = take(link.tree, task);
    const release = method1(link.tree, claim, "release", loop);
    add(link, failed, new Evaluate(release, true));
    const report = reference(link.tree, error);
    const failure = take(link.tree, report);
    add(link, failed, new Raise(failure));
    const action = link.tree.block(launch);
    const problem = link.tree.block(failed);
    add(link, body, new Protect(action, new Handler(error, problem), null));
    const table = backgroundTable(link, loop);
    const stored = waitType(link);
    const maker = typeValue(link.tree, stored);
    const empty = invoke0(link.tree, maker);
    const record = local(link, body, "record", empty);
    const moved = take(link.tree, task);
    const fill = method1(link.tree, record, "fill", moved);
    add(link, body, new Evaluate(fill, true));
    const owner = take(link.tree, record);
    put(link, body, table, key, owner);
    add(link, body, new Return(value));
    routine(link, "background_task", inputs, body, number, true);
}

function driveBackground(link: mut<Link>): void {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const number = link.plain(intrinsicUInt64);
    const key = inputsOf(link, inputs, "key", number, false);
    const flag = link.plain(intrinsicBool);
    const closing = inputsOf(link, inputs, "closing", flag, false);
    let body = new IdList<Statement>();
    const table = backgroundTable(link, loop);
    const type = waitType(link);
    const removed = pop(link, table, key, type);
    const record = local(link, body, "held", removed);
    const there = method0(link.tree, record, "there");
    const empty = negated(link.tree, there);
    let retired = new IdList<Statement>();
    done(link, retired, true);
    when(link, body, empty, retired);
    const task = method0(link.tree, record, "take");
    const release = method1(link.tree, task, "release", loop);
    let stop = new IdList<Statement>();
    add(link, stop, new Evaluate(release, true));
    done(link, stop, true);
    when(link, body, closing, stop);
    const ready = available(link, loop, key);
    let finish = new IdList<Statement>();
    const outcome = remove(link, loop, key);
    const error = local(link, finish, "report", outcome);
    const owner = method0(link.tree, record, "at");
    const tag = member(link.tree, owner, "kind");
    const kind = local(link, finish, "kind", tag);
    const claim = method0(link.tree, task, "claim");
    add(link, finish, new Evaluate(claim, false));
    forwardFailure(link, error, finish);
    discardValue(link, loop, key, kind, finish);
    done(link, finish, true);
    when(link, body, ready, finish);
    remember(link, loop, key, body);
    const parked = take(link.tree, record);
    put(link, body, table, key, parked);
    done(link, body, false);
    routine(link, "drive_background", inputs, body, flag, true);
}

export function writeMixed(link: mut<Link>): void {
    for (let i: uint32 = 0; i < link.names.frames.count(); i += 1) {
        if (!driven(link, i)) {
            continue;
        }
        drive(link, i);
        start(link, i);
    }
    writeWorkers(link);
    writeBackground(link);
    driveBackground(link);
}
