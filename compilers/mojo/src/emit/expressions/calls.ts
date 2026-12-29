import { whichConstructor } from "../adapters/apply.js";
import { member, invoke as invokeNative, reference, typeValue, type ExpressionId } from "../frame/expression.js";
import type { Reading } from "../frame/source.js";
import {
    type Target,
    type Submissions,
    Device,
    Callable,
    DispatchSlot,
    Forward,
    type Expression as SelectedExpression,
    type Invocation,
} from "@program/targets/control/bodies";
import { type ExpressionKind, Literal, type Call } from "@core/bodies/expressions";
import { type Suspension, type Activation, Immediate, type Use } from "@program/targets/control/events";
import { type borrow, Error, is, type uint32, type mut } from "@platform/core";
import { TextConstant } from "@core/storage/constant";
import { nativeCallee, foreignCall } from "../adapters/foreign.js";
import { Id } from "@base/identity/id";
import type { ExternalKey, InstanceKey, ClosureKey } from "@core/storage/key";
import { MachineTarget } from "@core/operations/machine";
import { rowCount, rowAt } from "@platform/list";
import { prepareLibrary } from "../adapters/library.js";
import { deviceCall } from "../adapters/device.js";
import { machineCall } from "../operations/machine.js";
import { valueType } from "../types/typing.js";
import { callResult, complete } from "../statements/exits.js";
import { viewCall } from "../values/view.js";
import type { Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function prepareCall(
    reading: Reading,
    frame: mut<Frame>,
    expression: SelectedExpression,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): ExpressionId {
    const invocation: borrow<Invocation> = call.target;
    const target: borrow<Target> = invocation.target;
    const specialized: borrow<Forward | Submissions | null> = expression.kernel;
    if (is<Id<ExternalKey>>(target)) {
        if (is<Device>(invocation.domain)) {
            const external = frame.link.program.external(target);
            const effect = external.rules.effects.device;
            const role = effect === null ? "" : (effect.role ?? "");
            if (role === "has" || role === "fail") {
                const last: uint32 = rowCount(call.inputs) - 1;
                const argument = rowAt(call.inputs, last);
                const child: borrow<ExpressionKind<Use, Invocation, Suspension>> = reading.body.expression(
                    argument.expression,
                ).kind;
                if (!is<Literal>(child)) {
                    throw new Error("Missing selected device literal");
                }
                const literal = frame.link.program.value(child.constant);
                if (!is<TextConstant>(literal)) {
                    throw new Error("Device literal must be text");
                }
                frame.deviceLiteral = literal.value;
            }
            const object = external.signature.receiver ? values.at(0) : null;
            return nativeCallee(frame.link, target, object);
        }
        return prepareLibrary(frame, invocation, values, target, expression);
    }
    if (specialized !== null && is<Forward>(specialized)) {
        const name = frame.link.host(specialized.number);
        return reference(frame.link.tree, name);
    }
    if (invocation.device !== null) {
        const index = frame.link.gpu.routine(invocation);
        const binding = frame.link.deviceRoutine(index);
        return reference(frame.link.tree, binding);
    }
    if (is<Id<InstanceKey>>(target)) {
        const built = frame.link.names.constructors.type(target);
        if (built !== null) {
            const type = valueType(frame.link, built);
            return typeValue(frame.link.tree, type);
        }
        const method = frame.link.names.methods.name(target);
        if (method !== null) {
            return member(frame.link.tree, values.at(0), method);
        }
        const binding = frame.link.instance(target);
        return reference(frame.link.tree, binding);
    }
    if (is<Id<ClosureKey>>(target)) {
        const binding = frame.link.closure(target);
        return reference(frame.link.tree, binding);
    }
    if (is<Callable>(target)) {
        const callee = frame.prepared;
        if (callee === null) {
            throw new Error("Missing evaluated callable");
        }
        return callee;
    }
    if (is<DispatchSlot>(target)) {
        return values.at(0);
    }
    const result = valueType(frame.link, target.type);
    return typeValue(frame.link.tree, result);
}

export function handoff(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: mut<IdList<Expression>>,
): void {
    const callee: borrow<Use | null> = call.callee;
    const receiver: borrow<Use | null> = call.receiver;
    if (callee !== null) {
        activate(reading, frame, callee);
    }
    if (receiver !== null) {
        activate(reading, frame, receiver);
    }
    for (let i: uint32 = 0; i < rowCount(call.inputs); i += 1) {
        activate(reading, frame, rowAt(call.inputs, i));
    }
    complete(reading, frame, call.handoff);
}

export function invoke(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    target: ExpressionId,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const chosen: borrow<Target> = invocation.target;
    let result: ExpressionId | null = null;
    if (is<MachineTarget>(chosen)) {
        result = machineCall(frame, call, values, chosen);
    } else if (is<Device>(invocation.domain)) {
        result = deviceCall(frame, invocation, values);
    } else if (is<Id<ExternalKey>>(chosen)) {
        result = foreignCall(frame.link, frame.loop, chosen, values);
    } else {
        let args = new IdList<Expression>();
        const receiver: borrow<Use | null> = call.receiver;
        const start: uint32 = receiver !== null ? 1 : 0;
        const localMethod = is<Id<InstanceKey>>(chosen) && frame.link.names.methods.name(chosen) !== null;
        if (is<Id<InstanceKey>>(chosen) && frame.link.names.constructors.type(chosen) !== null) {
            const number = frame.link.names.constructors.number(chosen);
            if (number !== 0) {
                args.append(whichConstructor(frame.link, number));
            }
        }
        if (invocation.requiresExecutor) {
            const loop = frame.loop;
            if (loop === null) {
                throw new Error("Missing selected executor");
            }
            args.append(loop);
        }
        if (receiver !== null && !localMethod) {
            args.append(values.at(0));
        }
        for (let i = start; i < values.count(); i += 1) {
            args.append(values.at(i));
        }
        if (is<DispatchSlot>(chosen)) {
            result = viewCall(frame, invocation, args, chosen);
        } else {
            result = invokeNative(frame.link.tree, target, args);
        }
    }
    return callResult(reading, frame, call.invoke, result, invocation.fails);
}

function activate(reading: Reading, frame: mut<Frame>, input: Use): void {
    const right: borrow<Activation | null> = input.activation;
    if (right !== null && !is<Immediate>(right)) {
        complete(reading, frame, input.handoff);
    }
}
