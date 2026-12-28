import type { ExecutorPlan } from "@program/targets/selection/executor";
// Lowering §34.2. The common loop calls a single step of the entry. No task handle escapes.
import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { InstanceId } from "@core/storage/key";
import { type borrow, Error, type mut } from "@platform/core";
import { runtimeFailure, runtimeStepends } from "../../runtime/catalog.js";
import type { Driver } from "../../selection/driver.js";
import { Binding } from "../../tree/binding.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicBool, intrinsicInt32 } from "../../tree/intrinsic.js";
import { FunctionItem } from "../../tree/item.js";
import { operatorEqual, operatorNotEqual } from "../../tree/operator.js";
import { Routine } from "../../tree/routine.js";
import { Assign, Evaluate, If, Raise, Return, type Statement, Variable } from "../../tree/statement.js";
import { Outcome, type Parameter, type Type } from "../../tree/type.js";
import { refusedError } from "../adapters/executor.js";
import { binary, type ExpressionId, integer, invoke, member, method0, method1, reference, truth } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
import { driverFunction } from "./dispatch.js";
import { loopParameter } from "./typing.js";

function routine(link: mut<Link>, binding: Id<Binding>, inputs: IdList<Parameter>, body: IdList<Statement>, result: Id<Type> | null): void {
    const parameters = link.tree.parameters.run(inputs);
    const error = link.runtimeType(runtimeFailure);
    const block = link.tree.block(body);
    const method = new Routine(parameters, new Outcome(result, error), block, false, null);
    link.item(new FunctionItem(binding, method));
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
    if (link.layout.looped(link.layout.bodies.instance(id))) inputs.append(loop);
    const binding = link.instance(id);
    return reference(link.tree, binding);
}

export function writeDriver(link: mut<Link>, driver: Driver, type: Id<Type>, fresh: ExpressionId): void {
    resume(link, driver, type, fresh);
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) throw new Error("Missing checked executor for main");
    const enter = plan.enter;
    const run = plan.run;
    const poll = plan.resumeType;
    const close = plan.endType;
    const listener = plan.offerType;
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
    drive.append(driverFunction(link, listener));
    const status = invoke(link.tree, owner, drive);
    const code = link.tree.bindings.add(new Binding("status"));
    const number = link.plain(intrinsicInt32);
    add(link, body, new Variable(code, number, status));
    const result = reference(link.tree, code);
    const zero = integer(link.tree, 0);
    const failed = binary(link.tree, operatorNotEqual, result, zero);
    let refusal = new IdList<Statement>();
    const pending = refusedError(link, loop);
    const error = method0(link.tree, pending, "take");
    let rejected = new IdList<Statement>();
    add(link, rejected, new Raise(error));
    const stop = link.tree.block(rejected);
    add(link, refusal, new If(pending, stop, null));
    const finalStatus = member(link.tree, loop, "status");
    add(link, refusal, new Assign(finalStatus, result));
    const failure = link.tree.block(refusal);
    add(link, body, new If(failed, failure, null));
    const name = link.tree.bindings.add(new Binding(driver.start));
    routine(link, name, inputs, body, null);
}
