import type { ExpressionKind } from "@core/bodies/expressions";
import type { Suspension } from "@program/targets/control/events";
import { BindingRef } from "@core/bodies/structure";
import { Read } from "@core/bodies/expressions";
import type { CallSignature } from "@core/storage/signature";
import type { TypeId } from "@types/rows/type-rows";
import { optionalPayload } from "@program/types/type-contents";
import type { TypeRow } from "@types/rows/type-rows";
import { Forms } from "../types/typing.js";
import { pack } from "../values/arm.js";
import { pointer } from "../../layout/loan.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Target as SharedTarget } from "@program/targets/control/bodies";
import { jobAt } from "../operations/job.js";
import { Id } from "@base/identity/id";
import { rowCount, rowAt } from "@platform/list";
import { is, Error, type uint32 } from "@platform/core";
import { type InstanceKey, type ExternalKey, type ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { Callable, DispatchSlot } from "@program/targets/control/bodies";
import { Lend, Immediate, MoveValue } from "@program/targets/control/events";
import { Invoke, Indirect, Dispatch, Builtin, Address, Launch, Truth } from "../../tree/expression.js";
import { arrowPath, externalName } from "../../selection/names.js";
import { concat } from "../../platform/format.js";
import { callerArgument } from "../../layout/driver.js";
import { eventAt } from "../frame/events.js";
import { machineCall } from "../operations/machine.js";
import { Hold } from "../../tree/statement.js";
import { operand } from "./expression.js";
import { applyChanges } from "../cleanup/ends.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import type { Expression as SelectedExpression, Invocation } from "@program/targets/control/bodies";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function prepareCall(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const callee: borrow<Use | null> = call.callee;
    const dest = callee === null ? frame.expression(new Truth(false)) : operand(frame, page, callee);
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null) {
        values.append(operand(frame, page, receiver));
    }
    let holdsOwner = receiver !== null && is<MoveValue>(receiver.access) && receiver.save !== null;
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        const use = rowAt(call.inputs, i);
        const value = operand(frame, page, use);
        if (holdsOwner && use.save === null && use.place === null && !use.mode.mutable()) {
            const name = frame.fresh();
            frame.statement(new Hold(name, value));
            const observed = frame.tree.read(name);
            values.append(jobAt(frame, page, call.target, i, observed));
        } else {
            values.append(jobAt(frame, page, call.target, i, value));
        }
        if (is<MoveValue>(use.access) && use.save !== null) {
            holdsOwner = true;
        }
    }
    return dest;
}

export function handoff(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    const receiver: borrow<Use | null> = call.receiver;
    const offset: uint32 = receiver === null ? 0 : 1;
    const signature: borrow<CallSignature | TypeId> = call.target.signature;
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        const use: borrow<Use> = receiver !== null && i === 0 ? receiver : rowAt(call.inputs, i - offset);
        if (is<Callable>(call.target.target) && is<Id<TypeRow>>(signature) && i >= offset) {
            const wanted = page.program.types.parameterType(signature, i - offset);
            const arm = optionalPayload(page.program, wanted);
            if (arm !== null && arm.same(page.body.expression(use.expression).type)) {
                const supplied = values.at(i);
                const value = pack(frame.tree, new Forms(page.program, page.layout), wanted, arm, supplied);
                values.replace(i, value);
            }
        }
        if (is<Lend>(use.access) && !is<Immediate>(use.activation)) {
            const value = values.at(i);
            const type = page.body.expression(use.expression).type;
            if (pointer(page.program, type, use.mode, page.layout) && !frame.tree.isReference(value)) {
                values.replace(i, frame.expression(new Address(value, use.mode.mutable(), false)));
            }
        }
    }
    applyChanges(frame, eventAt(page.body, call.handoff).changes);
    if (call.target.requiresExecutor) {
        callerArgument(frame.tree, values, call.target.retainsTask);
    }
}

export function invoke(
    frame: mut<Frame>,
    page: Source,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const destination: borrow<SharedTarget> = invocation.target;
    if (is<MachineTarget>(destination)) {
        return machineCall(frame, page, destination, call, values);
    }
    const callee: borrow<Use | null> = call.callee;
    if (is<Callable>(destination) && callee !== null) {
        const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = page.body.expression(callee.expression).kind;
        if (is<Read>(read) && is<BindingRef>(read.root)) {
            const closure = frame.directTarget(read.root);
            if (closure !== null) {
                const type = page.program.closure(closure).type;
                const exclusive = page.layout.environments.changes(type);
                let receiver = target;
                if (!page.program.callableOnce(type)) {
                    if (exclusive) {
                        const home = frame.name(read.root);
                        frame.tree.markWrite(home);
                    }
                    if (!is<Address>(frame.tree.expressions.at(target))) {
                        receiver = frame.expression(new Address(target, exclusive, false));
                    }
                }
                let inputs = new IdList<Expression>();
                inputs.append(receiver);
                for (let i: uint32 = 0; i < values.count(); i += 1) {
                    inputs.append(values.at(i));
                }
                const path = concat("crate::", page.layout.routines.closure(closure));
                const direct = new Builtin(path, frame.tree.expressions.run(inputs), invocation.fails);
                const id = frame.expression(direct);
                return invocation.retainsTask ? frame.expression(new Launch(id, 0, "retain", null)) : id;
            }
        }
    }
    const args = frame.tree.expressions.run(values);
    const fails = invocation.fails;
    let result: ExpressionId;
    if (is<Callable>(destination)) {
        if (callee === null) {
            throw new Error("Missing Rust callable value");
        }
        const type = page.body.expression(callee.expression).type;
        const form = page.layout.arrow(page.program, type);
        frame.tree.usage.invoke(arrowPath(type));
        let indirect = new Indirect(target, args, form.plain ? null : fails);
        indirect.form = form;
        result = frame.expression(indirect);
    } else if (is<DispatchSlot>(destination)) {
        result = frame.expression(new Dispatch(destination.position, args, fails, null));
    } else if (is<Id<InstanceKey>>(destination)) {
        result = frame.expression(new Invoke(page.layout.routines.at(destination), args, fails));
    } else {
        const path = is<Id<ClosureKey>>(destination)
            ? page.layout.routines.closure(destination)
            : externalName(destination);
        result = frame.expression(new Builtin(concat("crate::", path), args, fails));
    }
    if (invocation.retainsTask) {
        return frame.expression(new Launch(result, 0, "retain", null));
    }
    return result;
}
