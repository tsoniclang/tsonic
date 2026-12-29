// Part 5 §13. The common executor owns the task. The caller only owns a stop right.
import { IdList } from "@base/identity/list";
import { type borrow, Error, type mut } from "@platform/core";
import type { ExecutorPlan } from "@program/targets/selection/executor";
import type { TypeId } from "@types/rows/type-rows";
import type { Expression } from "../../tree/expression.js";
import { Evaluate, Return, type Statement } from "../../tree/statement.js";
import { type ExpressionId, invoke, reference } from "../frame/expression.js";
import type { Link } from "../frame/link.js";
import { add } from "../releases/stepped.js";
import { stopCallback } from "../types/dispatch.js";
import { backgroundTask } from "./mixed.js";

export function startBackground(link: mut<Link>, loop: ExpressionId, task: ExpressionId, type: TypeId): ExpressionId {
    const ticket = backgroundTask(link, loop, task);
    return stopCallback(link, type, ticket);
}

// Ordinary ends of this same callable type have no ticket and never enter this branch.
export function stopBackground(
    link: mut<Link>,
    loop: ExpressionId,
    ticket: ExpressionId,
    body: mut<IdList<Statement>>,
): void {
    const plan: borrow<ExecutorPlan | null> = link.names.executor;
    if (plan === null) {
        throw new Error("Missing executor for a background stop");
    }
    const stop = plan.stop;
    const binding = link.instance(stop);
    const callee = reference(link.tree, binding);
    let inputs = new IdList<Expression>();
    if (link.layout.looped(link.layout.bodies.instance(stop))) {
        inputs.append(loop);
    }
    inputs.append(ticket);
    const call = invoke(link.tree, callee, inputs);
    add(link, body, new Evaluate(call, true));
    add(link, body, new Return(null));
}
