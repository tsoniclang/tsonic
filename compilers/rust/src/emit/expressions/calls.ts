import { jobAt } from "../operations/job.js";
import { Id } from "@base/identity/id";
import { rowCount, rowAt } from "@platform/list";
import { is, type uint32 } from "@platform/core";
import { type InstanceKey, type ExternalKey, type ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { Callable, DispatchSlot } from "@program/targets/control/bodies";
import { Lend } from "@program/targets/control/events";
import { Invoke, Indirect, Dispatch, Builtin, Address, Launch, Truth } from "../../tree/expression.js";
import { externalName } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { callerArgument } from "../../layout/driver.js";
import { eventAt } from "../frame/events.js";
import { machineCall } from "../operations/machine.js";
import { operand } from "./expression.js";
import { applyChanges } from "../cleanup/ends.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function prepareCall(
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const callee = call.callee;
    const dest = callee === null ? frame.expression(new Truth(false)) : operand(frame, callee);
    const receiver = call.receiver;
    if (receiver !== null) values.append(operand(frame, receiver));
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const value = operand(frame, rowAt(call.inputs, i));
        values.append(jobAt(frame, call.target, i, value));
    }
    return dest;
}

export function handoff(frame: mut<Frame>, call: Call<Use, Invocation>, values: mut<IdList<Expression>>): void {
    const receiver = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const use = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (use.activation !== null && is<Lend>(use.access)) {
            const value = values.at(i);
            values.replace(
                i,
                frame.expression(new Address(value, use.mode.mutable(), frame.link.tree.isReference(value))),
            );
        }
    }
    applyChanges(frame, eventAt(frame.body, call.handoff).changes);
    if (call.target.requiresExecutor) callerArgument(frame.link.tree, values, call.target.retainsTask);
}

export function invoke(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation = call.target;
    const destination = invocation.target;
    if (is<MachineTarget>(destination)) return machineCall(frame, destination, call, values);
    const args = frame.link.tree.expressions.run(values);
    const fails = invocation.fails;
    let result: ExpressionId;
    if (is<Callable>(destination)) {
        result = frame.expression(new Indirect(target, args, fails));
    } else if (is<DispatchSlot>(destination)) {
        result = frame.expression(new Dispatch(destination.position, args, fails, null));
    } else if (is<Id<InstanceKey>>(destination)) {
        result = frame.expression(new Invoke(frame.link.layout.routines.at(destination), args, fails));
    } else {
        const path = is<Id<ClosureKey>>(destination)
            ? frame.link.layout.routines.closure(destination)
            : externalName(destination);
        result = frame.expression(new Builtin(concat("crate::", path), args, fails));
    }
    if (invocation.retainsTask) return frame.expression(new Launch(result, 0, "retain", null));
    return result;
}
