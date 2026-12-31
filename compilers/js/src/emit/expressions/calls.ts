import { ExpressionRef } from "@core/bodies/structure";
import { complete, quiet } from "../cleanup/entries.js";
import { explicitWork } from "../cleanup/groups.js";
import { held } from "../values/place.js";
import { bounds, load } from "./result.js";
import { releaser } from "../cleanup/release.js";
import type { Types } from "@types/formation/formation";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import { MachineTarget } from "@core/operations/machine";
import type { ClosureKey, ExternalKey, InstanceId, InstanceKey } from "@core/storage/key";
import { CallSignature } from "@core/storage/signature";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import { type List, replaceRow, rowAt, rowCount } from "@platform/list";
import {
    signalFailed as failed,
    signalReplacement as replacement,
    type Target,
    Callable,
    DispatchSlot,
    Forward,
    type Invocation,
    Submissions,
} from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { returnsPlace, takesPlace } from "../../layout/loans/forms.js";
import { replaceable } from "../../layout/model/shape.js";
import { memberName, methodsName } from "../../layout/model/view.js";
import { runtimeRetainTask } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import type { Statement } from "../../tree/statement.js";
import { eventAt } from "../frame/events.js";
import { create, type ExpressionId, nothing, invoke as callNative, member, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { Stored } from "../frame/address.js";
import { receiver } from "../values/view.js";
import { directMachine, emitMachine } from "./machine.js";

function resultKey(source: Source, target: Invocation): boolean {
    const signature = target.signature;
    if (is<CallSignature>(signature)) {
        return returnsPlace(source.program, signature);
    }
    const types: borrow<Types> = source.program.types;
    return replaceable(types, types.resultType(signature), types.resultBinding(signature).access);
}

export function directSlot(source: Source, call: Call<Use, Invocation>): InstanceId | null {
    const target: borrow<Target> = call.target.target;
    const signature = call.target.signature;
    if (!is<DispatchSlot>(target) || !is<CallSignature>(signature)) {
        return null;
    }
    const type = source.program.input(source.program.at(signature.inputs, 0)).type;
    const view = source.layout.classes.direct(type);
    return view === null ? null : source.program.at(source.program.delivery(view).functions, target.position);
}

function nativeTarget(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    inputs: List<Stored>,
    forward: Forward | null,
): ExpressionId {
    const target: borrow<Target> = call.target.target;
    if (forward !== null) {
        const helper = frame.link.host(source.program, forward.number);
        return reference(frame.link.tree, helper);
    }
    if (is<DispatchSlot>(target)) {
        const first: uint32 = call.callee === null ? 0 : 1;
        const receiver = rowAt(inputs, first).value;
        const slot = directSlot(source, call);
        if (slot !== null) {
            if (source.layout.classes.method(slot.position)) {
                return member(frame.link.tree, receiver, source.layout.classes.name(slot));
            }
            const binding = frame.link.instance(source.program, slot);
            return reference(frame.link.tree, binding);
        }
        const signature = call.target.signature;
        if (!is<CallSignature>(signature)) {
            throw new Error("A dispatch slot needs its receiver signature");
        }
        const contract = source.program.input(source.program.at(signature.inputs, 0)).type;
        const table = member(frame.link.tree, receiver, methodsName);
        return member(frame.link.tree, table, memberName(source.program, contract, target.position));
    }
    if (is<Callable>(target) || is<Id<ClosureKey>>(target)) {
        if (call.callee === null) {
            throw new Error("Missing evaluated callable");
        }
        return rowAt(inputs, 0).value;
    }
    if (is<Id<ExternalKey>>(target)) {
        const plain =
            source.program.external(target).rules.effects.runtime === null &&
            !source.layout.selection.facts.needsExecutorExternal(target);
        const name = frame.link.external(source.program, target, plain);
        return reference(frame.link.tree, name);
    }
    if (is<Id<InstanceKey>>(target)) {
        if (source.layout.classes.method(target.position)) {
            const first: uint32 = call.callee === null ? 0 : 1;
            const receiver = rowAt(inputs, first).value;
            return member(frame.link.tree, receiver, source.layout.classes.name(target));
        }
        const name = frame.link.instance(source.program, target);
        return reference(frame.link.tree, name);
    }
    throw new Error("Machine instruction passed to a JS call");
}

export function invoke(
    frame: mut<Frame>,
    source: Source,
    call: Call<Use, Invocation>,
    inputs: List<Stored>,
    use: Use,
): Stored {
    const target: borrow<Target> = call.target.target;
    if (is<MachineTarget>(target)) {
        return emitMachine(frame, source, target, inputs, use);
    }
    const kernel: borrow<Forward | Submissions | null> = source.body.expression(use.expression).kernel;
    const callee = nativeTarget(frame, source, call, inputs, is<Forward>(kernel) ? kernel : null);
    const first: uint32 = call.callee === null ? 0 : 1;
    let args = new IdList<Expression>();
    for (let i = first; i < rowCount(inputs); i += 1) {
        const item = rowAt(inputs, i);
        if (i === first && is<Id<InstanceKey>>(target) && source.layout.classes.method(target.position)) {
            continue;
        }
        if (i === first && is<DispatchSlot>(target)) {
            const slot = directSlot(source, call);
            if (slot !== null) {
                if (!source.layout.classes.method(slot.position)) {
                    args.append(item.value);
                }
                continue;
            }
            const signature = call.target.signature;
            if (!is<CallSignature>(signature)) {
                throw new Error("A dispatch slot needs its receiver signature");
            }
            const supplied = receiver(frame.link.tree, item.value, takesPlace(source.program, signature, 0));
            args.append(supplied.value);
            const location = supplied.key;
            if (location !== null) {
                args.append(location);
            }
            continue;
        }
        const launch = is<Submissions>(kernel) ? rowAt(kernel.launches, i - first) : null;
        if (launch !== null) {
            args.append(nothing(frame.link.tree));
        } else {
            args.append(item.value);
        }
        const key = item.key;
        if (key !== null) {
            args.append(key);
        }
    }
    const keyed = resultKey(source, call.target);
    if (keyed) {
        args.append(frame.keys());
    }
    const executor =
        is<Id<ExternalKey>>(target) && source.program.external(target).rules.effects.runtime === null
            ? source.layout.selection.facts.needsExecutorExternal(target)
            : call.target.requiresExecutor;
    if (executor) {
        args.append(frame.executorValue());
    }
    const made = is<Id<InstanceKey>>(target) && source.layout.classes.constructs(source.program, target);
    let value = made ? create(frame.link.tree, callee, args) : callNative(frame.link.tree, callee, args);
    if (call.target.retainsTask) {
        const signature = call.target.signature;
        const task = is<CallSignature>(signature) ? signature.result : source.program.types.resultType(signature);
        const payload = source.program.types.argument(task, 0);
        let retain = new IdList<Expression>();
        retain.append(value);
        retain.append(releaser(frame.link, source.program, source.layout, payload));
        retain.append(frame.link.driverFunction(source.program, source.layout.selection.facts.driver.frame));
        retain.append(frame.executorValue());
        value = frame.link.invoke(runtimeRetainTask, retain);
    }
    if (!keyed) {
        return new Stored(value, null);
    }
    const base = frame.keep(value, "base");
    const key = frame.returnedKey();
    return new Stored(base, frame.keep(key, "key"));
}

// Retain the part of the JS argument list still awaiting evaluation. The
// cursor moves only forwards, even with one prefix per argument.
export function holdInputs(frame: mut<Frame>, inputs: mut<List<Stored>>, first: uint32): uint32 {
    const limit = rowCount(inputs);
    for (let i = first; i < limit; i += 1) {
        const original = rowAt(inputs, i);
        const value = held(frame, original);
        replaceRow(inputs, i, value);
    }
    return limit;
}

// The statements of the next operand follow the inputs before it.
export function passInputs(
    frame: mut<Frame>,
    inputs: mut<List<Stored>>,
    first: uint32,
    prefix: IdList<Statement>,
): uint32 {
    if (prefix.count() === 0) {
        return first;
    }
    const checks = frame.link.tree.checksOnly(prefix);
    let next = rowCount(inputs);
    for (let i = first; i < rowCount(inputs); i += 1) {
        const original = rowAt(inputs, i);
        const key = original.key;
        if (checks && frame.link.tree.reads(original.value) && (key === null || frame.link.tree.reads(key))) {
            next = next < i ? next : i;
            continue;
        }
        const value = held(frame, original);
        replaceRow(inputs, i, value);
    }
    for (let j: uint32 = 0; j < prefix.count(); j += 1) {
        frame.include(prefix.at(j));
    }
    return next;
}

export function handoff(
    frame: mut<Frame>,
    source: Source,
    node: Call<Use, Invocation>,
    inputs: mut<List<Stored>>,
    first: uint32,
): void {
    const id = node.invoke.node;
    if (!is<ExpressionRef>(id)) {
        throw new Error("Invocation outside its call expression");
    }
    const row = source.body.expression(id);
    const event = eventAt(source.body, node.invoke);
    const target: borrow<Target> = node.target.target;
    const constraint = node.bounds;
    let barrier =
        constraint !== null ||
        !quiet(frame, source, node.handoff) ||
        (is<DispatchSlot>(target) && directSlot(source, node) === null) ||
        (is<MachineTarget>(target) && !directMachine(source, target, row.type)) ||
        is<Submissions>(row.kernel) ||
        (node.callee !== null && is<Forward>(row.kernel));
    if (!barrier && event.reachable) {
        barrier = explicitWork(frame, source, event, replacement) || explicitWork(frame, source, event, failed);
    }
    if (barrier) {
        holdInputs(frame, inputs, first);
    }
    if (constraint !== null) {
        const base = load(frame, rowAt(inputs, 0));
        bounds(frame, source, constraint, base);
        complete(frame, source, constraint);
    }
    complete(frame, source, node.handoff);
}
