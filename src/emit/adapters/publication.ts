// Lowering §34.8. The queue holds a concrete Work, a cell and the
// common port. Only the owner ever sees the waiting continuation.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import { type borrow, Error, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import { kindVoid } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../../platform/format.js";
import { runtimeFailure, runtimeFinishedJob, runtimeLockmutex, runtimeMutex, runtimeOutcome, runtimeUnreached } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { type Expression, receiver } from "../../tree/expression.js";
import { intrinsicBool, intrinsicOptional, intrinsicStaticString, intrinsicString, intrinsicUInt64 } from "../../tree/intrinsic.js";
import { copyNever, FunctionItem, Method, StructField, StructForm, StructItem } from "../../tree/item.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, Handler, If, Protect, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionEnd, Outcome, type Parameter, TruthName, type Type } from "../../tree/type.js";
import { negated } from "../control/control.js";
import { type ExpressionId, integer, invoke, invoke0, invoke1, invoke2, load, member, method0, method1, named,
    reference, take, text, typeValue } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
import { loopParameter, typeOf1, typeOf2, valueType } from "../types/typing.js";
import { runtimeCall2 } from "./apply.js";
import { dictionary, done, enter, inputsOf, pop, put, routine, saveValue, when } from "./mixed.js";
import { deliver, external, local, nextKey, optionalError, subscription, taskType } from "./subscription.js";
import { workType } from "./worker.js";

export function workerName(result: TypeId): string { return concat("drive_worker_", decimal(result.position)); }

export function firstWorker(link: Link, index: uint32): boolean {
    const type = link.names.functions.workers.at(index);
    for (let i: uint32 = 0; i < index; i += 1) if (type.same(link.names.functions.workers.at(i))) return false;
    return true;
}

function offset(link: Link, result: TypeId): uint32 {
    for (let i: uint32 = 0; i < link.names.functions.workers.count(); i += 1) {
        if (result.same(link.names.functions.workers.at(i))) return link.names.frames.count() + 3 + i;
    }
    throw new Error("Missing worker supplier");
}

function outcomeType(link: mut<Link>, result: TypeId): Id<Type> {
    const inner = link.program.types.argument(result, 0);
    const output = valueType(link, inner);
    const name = link.runtime(runtimeOutcome);
    return typeOf1(link, name, output);
}

function optionalOutcome(link: mut<Link>, result: TypeId): Id<Type> {
    const type = outcomeType(link, result);
    return typeOf1(link, intrinsicOptional, type);
}

function mutexType(link: mut<Link>, result: TypeId): Id<Type> {
    const type = optionalOutcome(link, result);
    const exposed = link.plain(new TruthName(true));
    const mutex = link.runtime(runtimeMutex);
    return typeOf2(link, mutex, type, exposed);
}

function cellType(link: mut<Link>, result: TypeId): Id<Type> {
    const mutex = mutexType(link, result);
    const arc = link.library("std.memory", "ArcPointer");
    return typeOf1(link, arc, mutex);
}

function createCell(link: mut<Link>, result: TypeId): ExpressionId {
    const outcome = optionalOutcome(link, result);
    const make = typeValue(link.tree, outcome);
    const empty = invoke0(link.tree, make);
    const mutex = mutexType(link, result);
    const construct = typeValue(link.tree, mutex);
    const lock = invoke1(link.tree, construct, empty);
    const type = cellType(link, result);
    const arc = typeValue(link.tree, type);
    return invoke1(link.tree, arc, lock);
}

function field(link: mut<Link>, name: string): ExpressionId {
    const self = link.tree.expressions.add(receiver);
    return member(link.tree, self, name);
}

function lock(link: mut<Link>, cell: ExpressionId, place: ExpressionId, body: mut<IdList<Statement>>): ExpressionId {
    const pointer = method0(link.tree, cell, "ptr");
    const mutex = load(link.tree, pointer, null);
    const action = runtimeCall2(link, runtimeLockmutex, mutex, place);
    return local(link, body, "guard", action);
}

function unlock(link: mut<Link>, guard: ExpressionId, body: mut<IdList<Statement>>): void {
    const held = take(link.tree, guard);
    const end = method0(link.tree, held, "release");
    add(link, body, new Evaluate(end, true));
}

// Consume each field before the worker's throwing call. Both rejection
// and the worker then own just their local Work and publication fields.
class Publication implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly ticket: ExpressionId;
    readonly port: ExpressionId;
    readonly cell: ExpressionId;
    readonly work: ExpressionId;

    constructor(link: mut<Link>, body: mut<IdList<Statement>>) {
        const where = field(link, "place");
        this.place = local(link, body, "place", where);
        const number = field(link, "ticket");
        this.ticket = local(link, body, "ticket", number);
        const target = field(link, "port");
        const port = take(link.tree, target);
        this.port = local(link, body, "port", port);
        const storage = field(link, "cell");
        const cell = take(link.tree, storage);
        this.cell = local(link, body, "cell", cell);
        const input = field(link, "work");
        const work = take(link.tree, input);
        this.work = local(link, body, "work", work);
    }
}

function publish(link: mut<Link>, result: TypeId, job: Publication, report: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("Posting requires an executor");
    const id = plan.post;
    if (link.layout.looped(link.layout.bodies.instance(id))) throw new Error("A cross-thread post cannot borrow the owner loop");
    let action = new IdList<Statement>();
    const guard = lock(link, job.cell, job.place, action);
    const at = method0(link.tree, guard, "at");
    const optional = optionalOutcome(link, result);
    const make = typeValue(link.tree, optional);
    const moved = take(link.tree, report);
    const ready = invoke1(link.tree, make, moved);
    add(link, action, new Assign(at, ready));
    unlock(link, guard, action);
    const target = link.instance(id);
    const callee = reference(link.tree, target);
    const post = invoke2(link.tree, callee, job.port, job.ticket);
    add(link, action, new Evaluate(post, true));

    // The private lock is never held across a call. Failure to notify
    // would strand the worker claim. Do not return as though it posted.
    let stop = new IdList<Statement>();
    const binding = link.runtime(runtimeUnreached);
    const name = reference(link.tree, binding);
    const fatal = invoke0(link.tree, name);
    add(link, stop, new Evaluate(fatal, true));
    const send = link.tree.block(action);
    const broken = link.tree.block(stop);
    add(link, body, new Protect(send, new Handler(null, broken), null));
}

function runWork(link: mut<Link>, work: ExpressionId, make: ExpressionId, output: ExpressionId): Statement {
    const owned = take(link.tree, work);
    const run = method0(link.tree, owned, "run");
    const success = invoke1(link.tree, make, run);
    let action = new IdList<Statement>();
    add(link, action, new Assign(output, success));
    const error = link.tree.bindings.add(new Binding("error"));
    const report = reference(link.tree, error);
    const string = link.tree.expressions.add(intrinsicString);
    const reason = invoke1(link.tree, string, report);
    const message = named(link.tree, "error", reason);
    const failure = invoke1(link.tree, make, message);
    let failed = new IdList<Statement>();
    add(link, failed, new Assign(output, failure));
    const execute = link.tree.block(action);
    const rejected = link.tree.block(failed);
    return new Protect(execute, new Handler(error, rejected), null);
}

function finishJob(link: mut<Link>, result: TypeId): Method {
    let inputs = new IdList<Parameter>();
    const flag = link.plain(intrinsicBool);
    const worker = inputsOf(link, inputs, "worker", flag, false);
    let body = new IdList<Statement>();
    const job = new Publication(link, body);
    const type = outcomeType(link, result);
    const name = link.tree.bindings.add(new Binding("outcome"));
    add(link, body, new Variable(name, type, null));
    const output = reference(link.tree, name);
    const make = typeValue(link.tree, type);
    let run = new IdList<Statement>();
    const call = runWork(link, job.work, make, output);
    add(link, run, call);
    let refused = new IdList<Statement>();
    const discard = take(link.tree, job.work);
    add(link, refused, new Evaluate(discard, false));
    const reason = text(link.tree, "The system has no thread left");
    const message = named(link.tree, "error", reason);
    const failure = invoke1(link.tree, make, message);
    add(link, refused, new Assign(output, failure));
    const action = link.tree.block(run);
    const reject = link.tree.block(refused);
    add(link, body, new If(worker, action, reject));
    publish(link, result, job, output, body);
    const parameters = link.tree.parameters.run(inputs);
    const block = link.tree.block(body);
    return new Method("finish", conventionEnd, null, new Routine(parameters, new Outcome(null, null), block, false, null));
}

function writeJob(link: mut<Link>, result: TypeId, work: Id<Type>, number: uint32): Id<Binding> {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("Missing common port");
    const portId = plan.portType;
    const port = valueType(link, portId);
    const cell = cellType(link, result);
    const ticket = link.plain(intrinsicUInt64);
    const place = link.plain(intrinsicStaticString);
    let fields = new IdList<StructField>();
    fields.append(link.tree.fields.add(new StructField("work", work)));
    fields.append(link.tree.fields.add(new StructField("cell", cell)));
    fields.append(link.tree.fields.add(new StructField("port", port)));
    fields.append(link.tree.fields.add(new StructField("ticket", ticket)));
    fields.append(link.tree.fields.add(new StructField("place", place)));
    let methods = new IdList<Method>();
    const finish = finishJob(link, result);
    methods.append(link.tree.methods.add(finish));
    const data = link.tree.fields.run(fields);
    const calls = link.tree.methods.run(methods);
    const name = link.tree.bindings.add(new Binding(concat("WorkerJob_", decimal(number))));
    const trait = link.runtime(runtimeFinishedJob);
    const form = new StructForm(false, false, copyNever, null, trait);
    link.item(new StructItem(name, form, data, calls, null));
    return name;
}

function workerTable(link: mut<Link>, result: TypeId, loop: ExpressionId, cell: Id<Type>): ExpressionId {
    return dictionary(link, loop, "@worker", decimal(result.position), cell);
}

function locations(link: mut<Link>, loop: ExpressionId): ExpressionId {
    const type = link.plain(intrinsicStaticString);
    const place = typeOf1(link, intrinsicOptional, type);
    return dictionary(link, loop, "@suspend", "locations", place);
}

function startWork(link: mut<Link>, result: TypeId, work: Id<Type>, job: Id<Binding>, number: uint32): Id<Binding> {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("Missing worker admission");
    const portId = plan.port;
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const item = inputsOf(link, inputs, "work", work, true);
    const site = link.plain(intrinsicStaticString);
    const place = inputsOf(link, inputs, "place", site, false);
    let body = new IdList<Statement>();
    const key = nextKey(link, loop, place, body);
    let args = new IdList<Expression>();
    const get = external(link, loop, portId, args);
    const read = invoke(link.tree, get, args);
    const port = local(link, body, "port", read);
    const fresh = createCell(link, result);
    const cell = local(link, body, "cell", fresh);
    const supplier = offset(link, result);
    const entry = enter(link, loop, key, supplier);
    const ticket = local(link, body, "ticket", entry);
    const type = cellType(link, result);
    const optional = typeOf1(link, intrinsicOptional, type);
    const table = workerTable(link, result, loop, optional);
    const constructor = typeValue(link.tree, optional);
    const copy = method0(link.tree, cell, "copy");
    const retained = invoke1(link.tree, constructor, copy);
    put(link, body, table, key, retained);
    const sites = locations(link, loop);
    const path = typeOf1(link, intrinsicOptional, site);
    const wrap = typeValue(link.tree, path);
    const saved = invoke1(link.tree, wrap, place);
    put(link, body, sites, key, saved);
    const make = reference(link.tree, job);
    let fields = new IdList<Expression>();
    fields.append(take(link.tree, item));
    fields.append(take(link.tree, cell));
    fields.append(take(link.tree, port));
    fields.append(ticket);
    fields.append(place);
    const payload = invoke(link.tree, make, fields);
    const submit = method1(link.tree, loop, "submit", payload);
    add(link, body, new Evaluate(submit, true));
    const handle = subscription(link, key, ticket, result.position + 1);
    add(link, body, new Return(handle));
    const target = link.tree.bindings.add(new Binding(concat("submit_worker_", decimal(number))));
    const parameters = link.tree.parameters.run(inputs);
    const failure = link.runtimeType(runtimeFailure);
    const task = taskType(link);
    const block = link.tree.block(body);
    link.item(new FunctionItem(target, new Routine(parameters, new Outcome(task, failure), block, false, null)));
    return target;
}

export function nativeTask(link: mut<Link>, loop: ExpressionId, result: TypeId, work: ExpressionId, place: ExpressionId): ExpressionId {
    const type = workType(link, work);
    const job = writeJob(link, result, type, work.position);
    const start = startWork(link, result, type, job, work.position);
    const target = reference(link.tree, start);
    let args = new IdList<Expression>();
    args.append(loop);
    args.append(work);
    args.append(place);
    return invoke(link.tree, target, args);
}

function consume(link: mut<Link>, result: TypeId, loop: ExpressionId, key: ExpressionId, report: ExpressionId, place: ExpressionId, body: mut<IdList<Statement>>): void {
    const optional = optionalError(link);
    const make = typeValue(link.tree, optional);
    const empty = invoke0(link.tree, make);
    const error = local(link, body, "failure", empty);
    let takeResult = new IdList<Statement>();
    const ready = take(link.tree, report);
    const value = method1(link.tree, ready, "open", place);
    const inner = link.program.types.argument(result, 0);
    if (link.program.types.kind(inner).same(kindVoid)) add(link, takeResult, new Evaluate(value, false));
    else saveValue(link, result, loop, key, value, takeResult);
    let failed = new IdList<Statement>();
    const caught = link.tree.bindings.add(new Binding("worker_error"));
    const problem = reference(link.tree, caught);
    const moved = take(link.tree, problem);
    const saved = invoke1(link.tree, make, moved);
    add(link, failed, new Assign(error, saved));
    const action = link.tree.block(takeResult);
    const rejection = link.tree.block(failed);
    add(link, body, new Protect(action, new Handler(caught, rejection), null));
    const answer = take(link.tree, error);
    deliver(link, loop, key, answer, body);
}

function pauseWorker(link: mut<Link>, result: TypeId, loop: ExpressionId, key: ExpressionId, cell: ExpressionId, place: ExpressionId, body: mut<IdList<Statement>>): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("Missing worker claim");
    const id = plan.worker;
    const type = cellType(link, result);
    const optional = typeOf1(link, intrinsicOptional, type);
    const table = workerTable(link, result, loop, optional);
    const constructor = typeValue(link.tree, optional);
    const moved = take(link.tree, cell);
    const saved = invoke1(link.tree, constructor, moved);
    put(link, body, table, key, saved);
    const sites = locations(link, loop);
    const path = link.plain(intrinsicStaticString);
    const location = typeOf1(link, intrinsicOptional, path);
    const make = typeValue(link.tree, location);
    const site = invoke1(link.tree, make, place);
    put(link, body, sites, key, site);
    let args = new IdList<Expression>();
    const claim = external(link, loop, id, args);
    const notify = invoke(link.tree, claim, args);
    add(link, body, new Evaluate(notify, true));
    done(link, body, false);
}

function driveWorker(link: mut<Link>, result: TypeId): void {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const number = link.plain(intrinsicUInt64);
    const key = inputsOf(link, inputs, "key", number, false);
    const flag = link.plain(intrinsicBool);
    const closing = inputsOf(link, inputs, "closing", flag, false);
    let body = new IdList<Statement>();
    const type = cellType(link, result);
    const optional = typeOf1(link, intrinsicOptional, type);
    const table = workerTable(link, result, loop, optional);
    const removed = pop(link, table, key, optional);
    const held = local(link, body, "held", removed);
    const path = link.plain(intrinsicStaticString);
    const site = typeOf1(link, intrinsicOptional, path);
    const sites = locations(link, loop);
    const lost = pop(link, sites, key, site);
    const location = local(link, body, "location", lost);
    let stop = new IdList<Statement>();
    done(link, stop, true);
    when(link, body, closing, stop);
    const missing = negated(link.tree, held);
    when(link, body, missing, stop);
    const takeCell = method0(link.tree, held, "take");
    const cell = local(link, body, "cell", takeCell);
    const takePlace = method0(link.tree, location, "take");
    const place = local(link, body, "place", takePlace);
    const guard = lock(link, cell, place, body);
    const stored = method0(link.tree, guard, "at");
    const empty = negated(link.tree, stored);
    let wait = new IdList<Statement>();
    unlock(link, guard, wait);
    pauseWorker(link, result, loop, key, cell, place, wait);
    when(link, body, empty, wait);
    const arrived = method0(link.tree, stored, "take");
    const outcome = local(link, body, "outcome", arrived);
    unlock(link, guard, body);
    consume(link, result, loop, key, outcome, place, body);
    done(link, body, true);
    routine(link, workerName(result), inputs, body, flag, true);
}

export function writeWorkers(link: mut<Link>): void {
    for (let i: uint32 = 0; i < link.names.functions.workers.count(); i += 1) {
        if (!firstWorker(link, i)) continue;
        const type = link.names.functions.workers.at(i);
        driveWorker(link, type);
    }
}
