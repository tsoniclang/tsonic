// Lowering §34.6. The common loop owns subscriptions and scheduling. A wait
// stores only the checked cancellation ticket and its individual answer key.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { type borrow, Error, type mut, move } from "@platform/core";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeFailure, runtimeMakefailure } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver, Subscript } from "../../tree/expression.js";
import { intrinsicOptional, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { copyNever, Method, StructEnd, StructField, StructForm, StructItem } from "../../tree/item.js";
import { IntegerLiteral } from "../../tree/literal.js";
import { operatorAdd, operatorEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, Handler, If, Inferred, Protect, Raise, Return, type Statement } from "../../tree/statement.js";
import { conventionEnd, Outcome, type Parameter, type Type } from "../../tree/type.js";
import { negated } from "../control/control.js";
import { binary, type ExpressionId, integer, invoke, invoke0, invoke1, invoke2, member, method0, method1, method2, reference,
    take, text, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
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

function word(link: mut<Link>, loop: ExpressionId, name: string): ExpressionId {
    const position = link.names.functions.state("@suspend", name);
    const type = link.plain(intrinsicUInt64);
    return executorState(link, loop, position, type);
}

function optionalError(link: mut<Link>): Id<Type> {
    const error = link.runtimeType(runtimeFailure);
    return typeOf1(link, intrinsicOptional, error);
}

function answers(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const position = link.names.functions.state("@suspend", "answers");
    const name = link.library("std.collections", "Dict");
    const key = link.plain(intrinsicUInt64);
    const error = optionalError(link);
    const type = typeOf2(link, name, key, error);
    return executorState(link, loop, position, type);
}

function external(link: mut<Link>, loop: ExpressionId, id: InstanceId, inputs: mut<IdList<Expression>>): ExpressionId {
    if (link.layout.looped(link.layout.bodies.instance(id))) inputs.append(loop);
    const name = link.instance(id);
    return reference(link.tree, name);
}

function local(link: mut<Link>, body: mut<IdList<Statement>>, name: string, value: ExpressionId): ExpressionId {
    const key = link.tree.bindings.add(new Binding(name));
    add(link, body, new Inferred(key, value, false));
    return reference(link.tree, key);
}

function remove(link: mut<Link>, loop: ExpressionId, key: ExpressionId): ExpressionId {
    const entries = answers(link, loop);
    const type = optionalError(link);
    const empty = typeValue(link.tree, type);
    const absent = invoke0(link.tree, empty);
    return method2(link.tree, entries, "pop", key, absent);
}

// Use the id of the result, never the address of a movable task. A subscription
// is entered once and is taken before this call, including on detach failure.
export function deliver(link: mut<Link>, loop: ExpressionId, key: ExpressionId, error: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("A delivery needs the checked executor");
    const port = plan.port;
    const post = plan.post;
    const entries = answers(link, loop);
    const destination = link.tree.expressions.add(new Subscript(entries, key));
    add(link, body, new Assign(destination, error));
    const waiting = word(link, loop, "waiting");
    const active = binary(link.tree, operatorEqual, waiting, key);
    let wake = new IdList<Statement>();
    const consumer = word(link, loop, "consumer");
    const ticket = local(link, wake, "waiter", consumer);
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
    add(link, body, new Return(null));
}

// Allocate before subscribe, which can call the user's register function.
export function subscribe(link: mut<Link>, loop: ExpressionId, inputs: IdList<Expression>, place: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("A subscription needs the checked executor");
    const id = plan.subscribe;
    const optional = plan.referencedType;
    const deliveryType = plan.deliverType;
    const serial = word(link, loop, "serial");
    const limit = link.tree.expressions.add(new IntegerLiteral(0xffff_ffff, 0xffff_ffff, false));
    const full = binary(link.tree, operatorEqual, serial, limit);
    let stop = new IdList<Statement>();
    const message = text(link.tree, "No subscription result numbers remain");
    const failure = runtimeCall2(link, runtimeMakefailure, message, place);
    add(link, stop, new Raise(failure));
    const refused = link.tree.block(stop);
    add(link, body, new If(full, refused, null));
    const one = integer(link.tree, 1);
    const next = binary(link.tree, operatorAdd, serial, one);
    add(link, body, new Assign(serial, next));
    const key = local(link, body, "answer", serial);

    let args = new IdList<Expression>();
    const begin = external(link, loop, id, args);
    args.append(inputs.at(0));
    args.append(inputs.at(1));
    const question = valueType(link, optional);
    const make = typeValue(link.tree, question);
    if (inputs.count() === 3) args.append(invoke0(link.tree, make));
    else args.append(invoke1(link.tree, make, inputs.at(2)));
    args.append(deliveryFunction(link, deliveryType, key));
    const start = invoke(link.tree, begin, args);
    const ticket = local(link, body, "ticket", start);
    const result = subscription(link, key, ticket);
    add(link, body, new Return(result));
}

function subscription(link: mut<Link>, key: ExpressionId, ticket: ExpressionId): ExpressionId {
    const task = link.common(taskName);
    const constructor = reference(link.tree, task);
    return invoke2(link.tree, constructor, key, ticket);
}

function cancel(link: mut<Link>, loop: ExpressionId, key: ExpressionId, ticket: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("A cancellation needs the checked executor");
    const id = plan.cancel;
    const removed = remove(link, loop, key);
    add(link, body, new Evaluate(removed, false));
    let args = new IdList<Expression>();
    const end = external(link, loop, id, args);
    args.append(ticket);
    const call = invoke(link.tree, end, args);
    add(link, body, new Evaluate(call, true));
}

function operation(link: mut<Link>, wait: boolean): Method {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const self = link.tree.expressions.add(receiver);
    const key = member(link.tree, self, answerKey);
    const ticket = member(link.tree, self, "ticket");
    let body = new IdList<Statement>();
    if (wait) {
        const plan: borrow<ExecutorPlan | null> = link.names.executor;
        if (plan === null) throw new Error("A wait needs the checked executor");
        const id = plan.current;
        let args = new IdList<Expression>();
        const current = external(link, loop, id, args);
        const read = invoke(link.tree, current, args);
        const caller = local(link, body, "caller", read);
        const consumer = word(link, loop, "consumer");
        const active = word(link, loop, "waiting");
        const held = word(link, loop, "ticket");
        add(link, body, new Assign(consumer, caller));
        add(link, body, new Assign(active, key));
        add(link, body, new Assign(held, ticket));
    } else cancel(link, loop, key, ticket, body);
    const parameters = link.tree.parameters.run(inputs);
    const failure = link.runtimeType(runtimeFailure);
    const block = link.tree.block(body);
    const routine = new Routine(parameters, new Outcome(null, failure), block, false, null);
    return new Method(wait ? "join" : "release", conventionEnd, null, routine);
}

export function writeSubscriptions(link: mut<Link>): void {
    if (link.names.functions.subscription === null) return;
    const name = link.common(taskName);
    let fields = new IdList<StructField>();
    const key = link.plain(intrinsicUInt64);
    fields.append(link.tree.fields.add(new StructField(answerKey, key)));
    fields.append(link.tree.fields.add(new StructField("ticket", key)));
    let methods = new IdList<Method>();
    const join = operation(link, true);
    methods.append(link.tree.methods.add(join));
    const close = operation(link, false);
    methods.append(link.tree.methods.add(close));
    const failure = link.runtimeType(runtimeFailure);
    const form = new StructForm(false, false, copyNever, new StructEnd(null, failure), null);
    const stored = link.tree.fields.run(fields);
    const entries = link.tree.methods.run(methods);
    link.item(new StructItem(name, form, stored, entries, null));
}

export function pendingAnswer(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const key = word(link, loop, "waiting");
    const table = answers(link, loop);
    const ready = method1(link.tree, table, "__contains__", key);
    return negated(link.tree, ready);
}

export function takeAnswer(link: mut<Link>, loop: ExpressionId): IdList<Statement> {
    let body = new IdList<Statement>();
    const waiting = word(link, loop, "waiting");
    const key = local(link, body, "completed", waiting);
    const zero = integer(link.tree, 0);
    add(link, body, new Assign(waiting, zero));
    const answer = remove(link, loop, key);
    const error = local(link, body, "delivery", answer);
    let fail = new IdList<Statement>();
    const report = method0(link.tree, error, "take");
    add(link, fail, new Raise(report));
    const failed = link.tree.block(fail);
    add(link, body, new If(error, failed, null));
    return move(body);
}

export function stopWait(link: mut<Link>, loop: ExpressionId, closing: ExpressionId, head: ExpressionId, body: mut<IdList<Statement>>): void {
    let stop = new IdList<Statement>();
    const waiting = word(link, loop, "waiting");
    const key = local(link, stop, "abandoned", waiting);
    const held = word(link, loop, "ticket");
    const ticket = local(link, stop, "subscription", held);
    const zero = integer(link.tree, 0);
    add(link, stop, new Assign(waiting, zero));
    let release = new IdList<Statement>();
    const task = subscription(link, key, ticket);
    const endTask = method1(link.tree, task, "release", loop);
    add(link, release, new Evaluate(endTask, true));
    let failed = new IdList<Statement>();
    const error = link.tree.bindings.add(new Binding("cancel_error"));
    const value = reference(link.tree, error);
    const failure = take(link.tree, value);
    const report = member(link.tree, head, "failure");
    add(link, failed, new Assign(report, failure));
    const cancellation = link.tree.block(release);
    const problem = link.tree.block(failed);
    add(link, stop, new Protect(cancellation, new Handler(error, problem), null));
    const end = link.tree.block(stop);
    add(link, body, new If(closing, end, null));
}
