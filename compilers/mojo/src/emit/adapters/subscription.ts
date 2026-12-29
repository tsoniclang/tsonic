// Lowering §34.6. The common loop owns subscriptions and scheduling. A wait
// stores only the checked cancellation ticket and its individual answer key.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { type borrow, Error, type mut, move, type uint32 } from "@platform/core";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeFailure, runtimeKeep, runtimeMakefailure, runtimeUnreached } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver, Subscript } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicUInt32, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { copyNever, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorAnd, operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import {
    Assign,
    Evaluate,
    Handler,
    If,
    Inferred,
    Protect,
    Raise,
    Return,
    type Statement,
} from "../../tree/statement.js";
import { conventionEnd, Outcome, type Parameter, type Type } from "../../tree/type.js";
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
    member,
    method0,
    method1,
    method2,
    reference,
    take,
    text,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
import { discardValue, writeMixed } from "./mixed.js";
import { deliveryFunction } from "../types/dispatch.js";
import { loopParameter, typeOf1, typeOf2, valueType } from "../types/typing.js";
import { runtimeCall2 } from "./apply.js";
import { executorState } from "./executor.js";

const taskName = "SubscriptionTask";
export const answerKey = "answer_key";

export function delivery(link: Link, type: TypeId): boolean {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    return link.names.functions.subscription !== null && plan !== null && type.same(plan.deliverType);
}

export function word(link: mut<Link>, loop: ExpressionId, name: string): ExpressionId {
    const position = link.names.functions.state("@suspend", name);
    const type = link.plain(intrinsicUInt64);
    return executorState(link, loop, position, type);
}

export function optionalError(link: mut<Link>): Id<Type> {
    const error = link.runtimeType(runtimeFailure);
    return typeOf1(link, intrinsicOptional, error);
}

export function answers(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const position = link.names.functions.state("@suspend", "answers");
    const name = link.library("std.collections", "Dict");
    const key = link.plain(intrinsicUInt64);
    const error = optionalError(link);
    const type = typeOf2(link, name, key, error);
    return executorState(link, loop, position, type);
}

export function external(
    link: mut<Link>,
    loop: ExpressionId,
    id: InstanceId,
    inputs: mut<IdList<Expression>>,
): ExpressionId {
    if (link.layout.looped(link.layout.bodies.instance(id))) {
        inputs.append(loop);
    }
    const name = link.instance(id);
    return reference(link.tree, name);
}

export function local(link: mut<Link>, body: mut<IdList<Statement>>, name: string, value: ExpressionId): ExpressionId {
    const key = link.tree.bindings.add(new Binding(name));
    add(link, body, new Inferred(key, value, false));
    return reference(link.tree, key);
}

export function remove(link: mut<Link>, loop: ExpressionId, key: ExpressionId): ExpressionId {
    const entries = answers(link, loop);
    const type = optionalError(link);
    const empty = typeValue(link.tree, type);
    const absent = invoke0(link.tree, empty);
    return method2(link.tree, entries, "pop", key, absent);
}

// Use the id of the result, never the address of a movable task. A subscription
// is entered once and is taken before this call, including on detach failure.
export function deliver(
    link: mut<Link>,
    loop: ExpressionId,
    key: ExpressionId,
    error: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("A delivery needs the checked executor");
    }
    const port = plan.port;
    const post = plan.post;
    const entries = answers(link, loop);
    const destination = link.tree.expressions.add(new Subscript(entries, key));
    add(link, body, new Assign(destination, error));
    const consumer = forget(link, loop, key);
    const ticket = local(link, body, "waiter", consumer);
    const zero = integer(link.tree, 0);
    const active = binary(link.tree, operatorNotEqual, ticket, zero);
    let wake = new IdList<Statement>();
    let read = new IdList<Expression>();
    const acquire = external(link, loop, port, read);
    const owner = invoke(link.tree, acquire, read);
    const held = local(link, wake, "port", owner);
    let args = new IdList<Expression>();
    const target = external(link, loop, post, args);
    args.append(held);
    args.append(ticket);
    const call = invoke(link.tree, target, args);
    add(link, wake, new Evaluate(call, true));
    const notify = link.tree.block(wake);
    add(link, body, new If(active, notify, null));
}

// Allocate before subscribe, which can call the user's register function.
export function subscribe(
    link: mut<Link>,
    loop: ExpressionId,
    inputs: IdList<Expression>,
    place: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("A subscription needs the checked executor");
    }
    const id = plan.subscribe;
    const optional = plan.referencedType;
    const deliveryType = plan.deliverType;
    const key = nextKey(link, loop, place, body);
    let args = new IdList<Expression>();
    const begin = external(link, loop, id, args);
    args.append(inputs.at(0));
    args.append(inputs.at(1));
    const question = valueType(link, optional);
    const make = typeValue(link.tree, question);
    if (inputs.count() === 3) {
        args.append(invoke0(link.tree, make));
    } else {
        args.append(invoke1(link.tree, make, inputs.at(2)));
    }
    args.append(deliveryFunction(link, deliveryType, key));
    const start = invoke(link.tree, begin, args);
    const ticket = local(link, body, "ticket", start);
    const result = subscription(link, key, ticket, 0);
    add(link, body, new Return(result));
}

export function nextKey(
    link: mut<Link>,
    loop: ExpressionId,
    place: ExpressionId | null,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const serial = word(link, loop, "serial");
    const limit = link.tree.expressions.add(new IntegerLiteral(0xffff_ffff, 0xffff_ffff, false));
    const full = binary(link.tree, operatorEqual, serial, limit);
    let stop = new IdList<Statement>();
    if (place === null) {
        const abort = link.runtime(runtimeUnreached);
        const name = reference(link.tree, abort);
        const fail = invoke0(link.tree, name);
        add(link, stop, new Evaluate(fail, true));
    } else {
        const message = text(link.tree, "No task result numbers remain");
        const failure = runtimeCall2(link, runtimeMakefailure, message, place);
        add(link, stop, new Raise(failure));
    }
    const refused = link.tree.block(stop);
    add(link, body, new If(full, refused, null));
    const one = integer(link.tree, 1);
    const next = binary(link.tree, operatorAdd, serial, one);
    add(link, body, new Assign(serial, next));
    return local(link, body, "answer", serial);
}

export function taskType(link: mut<Link>): Id<Type> {
    const name = link.common(taskName);
    return link.plain(name);
}

export function waitType(link: mut<Link>): Id<Type> {
    const name = link.runtime(runtimeKeep);
    const task = taskType(link);
    return typeOf1(link, name, task);
}

export function subscription(link: mut<Link>, key: ExpressionId, ticket: ExpressionId, kind: uint32): ExpressionId {
    const name = link.common(taskName);
    const constructor = reference(link.tree, name);
    const tag = integer(link.tree, kind);
    return invoke3(link.tree, constructor, key, ticket, tag);
}

function consumers(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const position = link.names.functions.state("@suspend", "consumers");
    const name = link.library("std.collections", "Dict");
    const key = link.plain(intrinsicUInt64);
    const type = typeOf2(link, name, key, key);
    return executorState(link, loop, position, type);
}

function forget(link: mut<Link>, loop: ExpressionId, key: ExpressionId): ExpressionId {
    const table = consumers(link, loop);
    const zero = integer(link.tree, 0);
    return method2(link.tree, table, "pop", key, zero);
}

export function remember(link: mut<Link>, loop: ExpressionId, key: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("A wait needs the checked executor");
    }
    const id = plan.current;
    if (!link.names.reached(id)) {
        return;
    }
    let args = new IdList<Expression>();
    const current = external(link, loop, id, args);
    const read = invoke(link.tree, current, args);
    const caller = local(link, body, "caller", read);
    const entries = consumers(link, loop);
    const destination = link.tree.expressions.add(new Subscript(entries, key));
    add(link, body, new Assign(destination, caller));
}

export function waitingKey(link: mut<Link>, frame: ExpressionId): ExpressionId {
    const slot = member(link.tree, frame, "awaited");
    const task = method0(link.tree, slot, "at");
    return member(link.tree, task, answerKey);
}

export function watch(link: mut<Link>, loop: ExpressionId, frame: ExpressionId, body: mut<IdList<Statement>>): void {
    const slot = member(link.tree, frame, "awaited");
    const active = method0(link.tree, slot, "there");
    let register = new IdList<Statement>();
    const key = waitingKey(link, frame);
    remember(link, loop, key, register);
    if (register.count() === 0) {
        return;
    }
    const notify = link.tree.block(register);
    add(link, body, new If(active, notify, null));
}

// The checked callback has already removed the only producer before publication.
function closeTicket(
    link: mut<Link>,
    loop: ExpressionId,
    id: InstanceId,
    ticket: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    let args = new IdList<Expression>();
    const end = external(link, loop, id, args);
    args.append(ticket);
    const call = invoke(link.tree, end, args);
    add(link, body, new Evaluate(call, true));
}

function release(link: mut<Link>): Method {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("No executor for a task");
    }
    const cancel = plan.cancel;
    const stop = plan.stop;
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const self = link.tree.expressions.add(receiver);
    const key = member(link.tree, self, answerKey);
    const ticket = member(link.tree, self, "ticket");
    const kind = member(link.tree, self, "kind");
    let body = new IdList<Statement>();
    const forgotten = forget(link, loop, key);
    add(link, body, new Evaluate(forgotten, false));
    const ready = available(link, loop, key);
    let completed = new IdList<Statement>();
    const removed = remove(link, loop, key);
    const error = local(link, completed, "error", removed);
    const success = negated(link.tree, error);
    let discard = new IdList<Statement>();
    discardValue(link, loop, key, kind, discard);
    if (discard.count() !== 0) {
        const dispose = link.tree.block(discard);
        add(link, completed, new If(success, dispose, null));
    }
    add(link, completed, new Return(null));
    const done = link.tree.block(completed);
    add(link, body, new If(ready, done, null));
    if (link.names.functions.subscription !== null) {
        const zero = integer(link.tree, 0);
        const direct = binary(link.tree, operatorEqual, kind, zero);
        let ordinary = new IdList<Statement>();
        closeTicket(link, loop, cancel, ticket, ordinary);
        add(link, ordinary, new Return(null));
        const detach = link.tree.block(ordinary);
        add(link, body, new If(direct, detach, null));
    }
    closeTicket(link, loop, stop, ticket, body);
    const parameters = link.tree.parameters.run(inputs);
    const failure = link.runtimeType(runtimeFailure);
    const block = link.tree.block(body);
    return new Method(
        "release",
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(null, failure), block, false, null),
    );
}

function claim(link: mut<Link>): Method {
    const self = link.tree.expressions.add(receiver);
    const key = member(link.tree, self, answerKey);
    let body = new IdList<Statement>();
    add(link, body, new Return(key));
    const parameters = link.tree.parameters.run(new IdList<Parameter>());
    const number = link.plain(intrinsicUInt64);
    const block = link.tree.block(body);
    return new Method(
        "claim",
        conventionEnd,
        null,
        new Routine(parameters, new Outcome(number, null), block, false, null),
    );
}

export function writeSubscriptions(link: mut<Link>): void {
    if (!link.names.functions.mixed) {
        return;
    }
    const name = link.common(taskName);
    let fields = new IdList<StructField>();
    const key = link.plain(intrinsicUInt64);
    const kind = link.plain(intrinsicUInt32);
    fields.append(link.tree.fields.add(new StructField(answerKey, key)));
    fields.append(link.tree.fields.add(new StructField("ticket", key)));
    fields.append(link.tree.fields.add(new StructField("kind", kind)));
    let methods = new IdList<Method>();
    const join = claim(link);
    methods.append(link.tree.methods.add(join));
    const close = release(link);
    methods.append(link.tree.methods.add(close));
    const failure = link.runtimeType(runtimeFailure);
    const form = new StructForm(false, false, copyNever, new StructEnd(null, failure), null);
    const stored = link.tree.fields.run(fields);
    const entries = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, stored, entries, null));
    writeMixed(link);
}

export function available(link: mut<Link>, loop: ExpressionId, key: ExpressionId): ExpressionId {
    const table = answers(link, loop);
    return method1(link.tree, table, "__contains__", key);
}

export function pendingAnswer(link: mut<Link>, loop: ExpressionId, frame: ExpressionId): ExpressionId {
    const key = waitingKey(link, frame);
    const ready = available(link, loop, key);
    return negated(link.tree, ready);
}

export function takeAnswer(
    link: mut<Link>,
    loop: ExpressionId,
    frame: ExpressionId,
    body: mut<IdList<Statement>>,
): ExpressionId {
    const slot = member(link.tree, frame, "awaited");
    const owned = method0(link.tree, slot, "take");
    const number = method0(link.tree, owned, "claim");
    const key = local(link, body, "completed", number);
    const answer = remove(link, loop, key);
    const error = local(link, body, "delivery", answer);
    let fail = new IdList<Statement>();
    const report = method0(link.tree, error, "take");
    add(link, fail, new Raise(report));
    const failed = link.tree.block(fail);
    add(link, body, new If(error, failed, null));
    return key;
}

export function stopWait(
    link: mut<Link>,
    loop: ExpressionId,
    closing: ExpressionId,
    frame: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    let release = new IdList<Statement>();
    const slot = member(link.tree, frame, "awaited");
    const task = method0(link.tree, slot, "take");
    const endTask = method1(link.tree, task, "release", loop);
    add(link, release, new Evaluate(endTask, true));
    let failed = new IdList<Statement>();
    const error = link.tree.bindings.add(new Binding("cancel_error"));
    const value = reference(link.tree, error);
    const failure = take(link.tree, value);
    const base = member(link.tree, frame, "base");
    const head = member(link.tree, base, "head");
    const report = member(link.tree, head, "failure");
    add(link, failed, new Assign(report, failure));
    const cancellation = link.tree.block(release);
    const problem = link.tree.block(failed);
    let stop = new IdList<Statement>();
    add(link, stop, new Protect(cancellation, new Handler(error, problem), null));
    const end = link.tree.block(stop);
    const live = method0(link.tree, slot, "there");
    const active = binary(link.tree, operatorAnd, closing, live);
    add(link, body, new If(active, end, null));
}
