import { watch, stopWait } from "../adapters/subscription.js";
import type { ExecutorPlan } from "@program/targets/selection/executor";
// Lowering §34.2. The common loop calls a single step of the entry. No task handle escapes.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { type borrow, Error, type mut } from "@platform/core";
import { runtimeFailure, runtimeStepends } from "../../runtime/catalog.js";
import type { Driver } from "../../selection/driver.js";
import { Binding } from "../../tree/binding.js";
import { Choice, type Expression } from "../../tree/expression.js";
import { intrinsicBool, intrinsicInt32, intrinsicOptional } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorAnd, operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Raise, Return, type Statement, Variable } from "../../tree/statement.js";
import { conventionRead, Outcome, Parameter, type Type } from "../../tree/type.js";
import {
    binary,
    type ExpressionId,
    integer,
    invoke,
    invoke1,
    load,
    member,
    method0,
    method1,
    reference,
    take,
    truth,
    typeValue,
} from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
import { driverFunction } from "./dispatch.js";
import { executorState } from "../adapters/executor.js";
import { negated } from "../control/control.js";
import { loopParameter, typeOf1 } from "./typing.js";

function routine(
    link: mut<Link>,
    binding: Id<Binding>,
    inputs: IdList<Parameter>,
    body: IdList<Statement>,
    result: Id<Type> | null,
): void {
    const parameters = link.tree.parameters.run(inputs);
    const error = link.runtimeType(runtimeFailure);
    const block = link.tree.block(body);
    const method = new Routine(parameters, new Outcome(result, error), block, false, null);
    link.item(new FunctionItem(binding, method));
}

// §34.5. The concrete frame stays at a fixed location even while another
// executor slot is allocated by the step. Neither supplier retains a loan.
function suspended(link: mut<Link>, driver: Driver, type: Id<Type>, fresh: ExpressionId): void {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    const flag = link.tree.bindings.add(new Binding("closing"));
    const result = link.plain(intrinsicBool);
    inputs.append(link.tree.parameters.add(new Parameter(conventionRead, flag, result)));
    const closing = reference(link.tree, flag);
    const pointer = link.library("std.memory", "OwnedPointer");
    const owner = typeOf1(link, pointer, type);
    const optional = typeOf1(link, intrinsicOptional, owner);
    const slot = link.names.functions.state("@entry", "frame");
    const state = executorState(link, loop, slot, optional);
    const empty = negated(link.tree, state);
    const idle = binary(link.tree, operatorAnd, closing, empty);
    const yes = truth(link.tree, true);
    let done = new IdList<Statement>();
    add(link, done, new Return(yes));
    const ended = link.tree.block(done);
    let body = new IdList<Statement>();
    add(link, body, new If(idle, ended, null));

    const ready = method0(link.tree, state, "take");
    const constructor = typeValue(link.tree, owner);
    const opened = invoke1(link.tree, constructor, fresh);
    const initial = link.tree.expressions.add(new Choice(state, ready, opened));
    const binding = link.tree.bindings.add(new Binding("owner"));
    add(link, body, new Variable(binding, owner, initial));
    const held = reference(link.tree, binding);
    const frame = load(link.tree, held, null);
    const base = member(link.tree, frame, "base");
    const head = member(link.tree, base, "head");
    const stopping = member(link.tree, head, "closing");
    add(link, body, new Assign(stopping, closing));
    stopWait(link, loop, closing, frame, body);
    const step = method1(link.tree, frame, "step", loop);
    const finished = link.runtime(runtimeStepends);
    const terminal = reference(link.tree, finished);
    const complete = binary(link.tree, operatorEqual, step, terminal);
    const report = member(link.tree, head, "failure");
    const failed = method0(link.tree, report, "take");
    let raise = new IdList<Statement>();
    add(link, raise, new Raise(failed));
    const rejected = link.tree.block(raise);
    let check = new IdList<Statement>();
    add(link, check, new If(report, rejected, null));
    add(link, check, new Return(yes));
    const finish = link.tree.block(check);
    add(link, body, new If(complete, finish, null));

    watch(link, loop, frame, body);
    const maker = typeValue(link.tree, optional);
    const transfer = take(link.tree, held);
    const parked = invoke1(link.tree, maker, transfer);
    add(link, body, new Assign(state, parked));
    const no = truth(link.tree, false);
    add(link, body, new Return(no));
    const callee = link.entryResume(driver.main, driver.resume);
    routine(link, callee, inputs, body, result);
}

function resume(link: mut<Link>, driver: Driver, type: Id<Type>, fresh: ExpressionId): void {
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    let body = new IdList<Statement>();
    const binding = link.tree.bindings.add(new Binding("frame"));
    add(link, body, new Variable(binding, type, fresh));
    const frame = reference(link.tree, binding);
    const step = method1(link.tree, frame, "step", loop);
    const ended = link.runtime(runtimeStepends);
    const done = reference(link.tree, ended);
    const complete = binary(link.tree, operatorEqual, step, done);
    add(link, body, new Return(complete));
    const result = link.plain(intrinsicBool);
    const callee = link.entryResume(driver.main, driver.resume);
    routine(link, callee, inputs, body, result);
}

function target(link: mut<Link>, id: InstanceId, loop: ExpressionId, inputs: mut<IdList<Expression>>): ExpressionId {
    if (link.layout.looped(link.layout.bodies.instance(id))) {
        inputs.append(loop);
    }
    const binding = link.instance(id);
    return reference(link.tree, binding);
}

export function writeDriver(link: mut<Link>, driver: Driver, type: Id<Type>, fresh: ExpressionId): void {
    if (driver.waiting) {
        suspended(link, driver, type, fresh);
    } else {
        resume(link, driver, type, fresh);
    }
    writeStart(link, driver);
}

export function writeStart(link: mut<Link>, driver: Driver): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("Missing checked executor for main");
    }
    const enter = plan.enter;
    const run = plan.run;
    const poll = plan.resumeType;
    const close = plan.endType;
    let inputs = new IdList<Parameter>();
    const loop = loopParameter(link, inputs);
    let body = new IdList<Statement>();
    let start = new IdList<Expression>();
    const begin = target(link, enter, loop, start);
    start.append(driverFunction(link, poll));
    start.append(driverFunction(link, close));
    start.append(truth(link.tree, true));
    start.append(truth(link.tree, false));
    const ticket = invoke(link.tree, begin, start);
    add(link, body, new Evaluate(ticket, false));

    let drive = new IdList<Expression>();
    const owner = target(link, run, loop, drive);
    const status = invoke(link.tree, owner, drive);
    const code = link.tree.bindings.add(new Binding("status"));
    const number = link.plain(intrinsicInt32);
    add(link, body, new Variable(code, number, status));
    const result = reference(link.tree, code);
    const zero = integer(link.tree, 0);
    const failed = binary(link.tree, operatorNotEqual, result, zero);
    let refusal = new IdList<Statement>();
    const finalStatus = member(link.tree, loop, "status");
    add(link, refusal, new Assign(finalStatus, result));
    const failure = link.tree.block(refusal);
    add(link, body, new If(failed, failure, null));
    const name = link.tree.bindings.add(new Binding(driver.start));
    routine(link, name, inputs, body, null);
}
