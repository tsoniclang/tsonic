import type { Binding } from "../../tree/binding.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Block } from "../../tree/block.js";
import { viewCall } from "../values/view.js";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import { ExpressionRef } from "@core/bodies/structure";
import {
    MachineTarget,
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    ListAction,
    listPop,
    listPush,
    listRemove,
    listReserve,
    Resize,
    projection,
    storageAllocate,
    Atomic,
    interiorEnclose,
    storageEnd,
    ErrorAction,
    Interior,
    errorMessage,
    errorNativeError,
    interiorOpen,
    ScalarUnit,
    SliceAction,
    Storage,
} from "@core/operations/machine";
import { type ExternalId, type ExternalKey, type InstanceKey } from "@core/storage/key";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32, ImplicitlyCopyable } from "@platform/core";
import { rowCount, rowAt } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import { Device, Callable, DispatchSlot } from "@program/targets/control/bodies";
import type { Target, Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { kindCallable } from "@types/domains/domains";
import { whichConstructor, runtimeCall, runtimeCall2, runtimeCall3 } from "../adapters/apply.js";
import { devicePlace, noted } from "../adapters/checks.js";
import { combine } from "../adapters/combine.js";
import { callerExecutor } from "../adapters/driver.js";
import { converted, nativeCallee, foreignCall, ForeignSite } from "../adapters/foreign.js";
import { counted } from "../adapters/view.js";
import { directCallee } from "../expressions/places.js";
import { outcomesAt, eventAt } from "../frame/events.js";
import { member, reference, truth, invoke0, invoke, binary, method0, load } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { RemovedRange } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import { partCall, part, plainCall, size, pop, append, removeContents, inputType, listCall } from "./list.js";
import { exchange, interiorName, construct, storage, scalar } from "./machine.js";
import { wordCall } from "./word.js";
import { callResult } from "../statements/exits.js";
import { captureName, capturedArgument } from "../types/environment.js";
import { valueType } from "../types/typing.js";
import { armOut } from "../values/arm.js";
import { absence } from "../../layout/union.js";
import {
    runtimeAppendone,
    runtimeInsertone,
    runtimeDrainlist,
    runtimeExchangeat,
    runtimeDetachafter,
    runtimeDuplicate,
    runtimeReserveadditional,
    runtimeRemoveat,
    runtimeResizelist,
    runtimeFromnative,
    runtimeMakefailure,
} from "../../runtime/catalog.js";
import { encodedField } from "../../selection/native.js";
import { Member } from "../../tree/expression.js";
import type { Expression } from "../../tree/expression.js";
import { absent } from "../../tree/literal.js";
import { operatorLess } from "../../tree/operator.js";
import { Evaluate, While } from "../../tree/statement.js";
import type { Statement } from "../../tree/statement.js";
import { CountName } from "../../tree/type.js";
import type { Type } from "../../tree/type.js";

function shared(frame: mut<Frame>, target: ExternalId, object: ExpressionId, site: uint32): ExpressionId {
    const actuals = frame.link.program.external(target).application.actuals;
    const type = frame.link.program.at(actuals, 0);
    const size = frame.link.program.types.size(frame.link.program.at(actuals, 1));
    if (size === null) {
        throw new Error("A shared allocation without its static extent");
    }
    let parameters = new IdList<Type>();
    parameters.append(valueType(frame.link, type));
    parameters.append(frame.link.plain(new CountName(size)));
    parameters.append(frame.link.plain(new CountName(site)));
    const types = frame.link.tree.types.run(parameters);
    const name = frame.link.names.functions.at(target).name;
    return frame.link.tree.addExpression(new Member(object, name, types));
}

function native(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: ExternalId,
    prepared: PreparedCall,
): ExpressionId {
    const external = frame.link.program.external(target);
    const effect = external.rules.effects.device;
    if (!frame.link.inDevice()) {
        throw new Error("A device operation outside device code");
    }
    if (effect === null) {
        // KERNEL02 refuses every host call that a device can come to. Two contradictory tests stand around this one.
        const abort = frame.link.library("std.os", "abort");
        const callee = reference(frame.link.tree, abort);
        return invoke0(frame.link.tree, callee);
    }
    const role = effect.role ?? "";
    const placed = effect.place;
    const signature = external.signature.inputs;
    const receiver = external.signature.receiver;
    const origin = prepared.site;
    if (role === "has" || role === "fail") {
        const literal = prepared.diagnostic;
        if (literal === null) {
            throw new Error("A device operation without its literal");
        }
        if (role === "fail") {
            return noted(frame, origin, 3, literal);
        }
        const answer = frame.link.current().answer(frame.link.program, literal);
        return truth(frame.link.tree, answer);
    }
    const object = receiver ? values.at(0) : null;
    let callee: ExpressionId;
    if (role === "shared" && object !== null) {
        if (frame.link.variant === null) {
            throw new Error("Shared memory outside launch");
        }
        const site = frame.link.variant.allocation();
        callee = shared(frame, target, object, site);
    } else {
        callee = nativeCallee(frame.link, target, null, object);
    }
    let inputs = new IdList<Expression>();
    for (let i: uint32 = receiver ? 1 : 0; i < values.count(); i += 1) {
        const value = values.at(i);
        const type = frame.link.program.input(frame.link.program.at(signature, i)).type;
        if (frame.link.program.types.kind(type).same(kindCallable)) {
            inputs.append(combine(frame, call, i, value));
            continue;
        }
        const field = encodedField(frame.link.program, type);
        const row = frame.link.names.functions.at(target);
        const conversion = frame.link.names.functions.conversion(row, i);
        inputs.append(
            field === null ? converted(frame.link, conversion, value, type) : member(frame.link.tree, value, field),
        );
    }
    if (placed) {
        inputs.append(devicePlace(frame.link, origin, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}

export function deviceCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    prepared: PreparedCall,
): ExpressionId | null {
    const target: borrow<Target> = call.target;
    let placed = false;
    if (is<Id<ExternalKey>>(target)) {
        const external = frame.link.program.external(target);
        if (external.deviceBody === null) {
            return native(frame, call, values, target, prepared);
        }
        const effect = external.rules.effects.device;
        if (effect === null) {
            throw new Error("Device method lacks its declaration");
        }
        placed = effect.place;
    }
    const child = call.device;
    if (child === null) {
        throw new Error("Missing closed device invocation");
    }
    const binding = frame.link.deviceRoutine(child);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    inputs.append(frame.at());
    const body = frame.link.layout.selected.body(child, new Device());
    for (let i: uint32 = 0; i < rowCount(body.signature.captures); i += 1) {
        const captured = prepared.callee;
        if (captured === null) {
            throw new Error("Missing device closure environment");
        }
        inputs.append(member(frame.link.tree, captured, captureName(i)));
    }
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        inputs.append(values.at(i));
    }
    if (placed) {
        inputs.append(devicePlace(frame.link, prepared.site, ""));
    }
    return invoke(frame.link.tree, callee, inputs);
}

export class PreparedCall implements ImplicitlyCopyable {
    readonly target: ExpressionId | null;
    // The value that is listCall, or the captures of an arrow that is called by its name.
    readonly callee: ExpressionId | null;
    readonly direct: boolean;
    readonly site: SourceSite;
    readonly diagnostic: string | null;
    constructor(
        target: ExpressionId | null,
        callee: ExpressionId | null,
        direct: boolean,
        site: SourceSite,
        diagnostic: string | null,
    ) {
        this.target = target;
        this.callee = callee;
        this.direct = direct;
        this.site = site;
        this.diagnostic = diagnostic;
    }
}

export function operationBinding(frame: Frame, call: Call<Use, Invocation>): Id<Binding> | null {
    const caller = frame.link.genericRoutine;
    const node = call.invoke.node;
    if (caller === null || frame.link.operationBindings.count() === 0 || !is<ExpressionRef>(node)) {
        return null;
    }
    const key = frame.link.names.families.source.requirement(caller, node);
    if (key === null) {
        return null;
    }
    const index = frame.link.names.families.contracts.operands.find(caller, key.owner, key);
    return index === null ? null : frame.link.operationBindings.at(index);
}

// The callee as the declaration of the caller names it.
export function calledSource(frame: Frame, call: Call<Use, Invocation>): InstanceKey | null {
    const caller = frame.body.id;
    const node = call.invoke.node;
    return frame.link.variables === null || !is<Id<InstanceKey>>(caller) || !is<ExpressionRef>(node)
        ? null
        : frame.link.names.families.source.call(caller, node);
}

export function writeTarget(
    reading: Reading,
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    prepared: PreparedCall,
    values: IdList<Expression>,
): ExpressionId | null {
    const invocation: borrow<Invocation> = call.target;
    const chosen: borrow<Target> = invocation.target;
    let result: ExpressionId | Block | null = null;
    if (is<MachineTarget>(chosen)) {
        result = machineCall(frame, call, values, chosen, prepared.site);
    } else if (is<Device>(invocation.domain)) {
        result = deviceCall(frame, invocation, values, prepared);
    } else if (is<Id<ExternalKey>>(chosen)) {
        const source = calledSource(frame, call);
        result = foreignCall(frame.link, frame.loop, chosen, values, new ForeignSite(source, invocation.scopedWorker));
    } else {
        let args = new IdList<Expression>();
        const receiver: borrow<Use | null> = call.receiver;
        const localMethod =
            is<Id<InstanceKey>>(chosen) &&
            frame.link.names.methods.name(chosen) !== null &&
            operationBinding(frame, call) === null;
        const start: uint32 = receiver !== null || localMethod ? 1 : 0;
        if (is<Id<InstanceKey>>(chosen) && frame.link.names.constructors.type(chosen) !== null) {
            const number = frame.link.names.constructors.number(chosen);
            if (number !== 0) {
                args.append(whichConstructor(frame.link, number));
            }
        }
        const arrow = prepared.direct ? directCallee(reading, frame, call) : null;
        const captured = prepared.callee;
        if (captured !== null && arrow !== null) {
            args.append(capturedArgument(frame.link, arrow, captured));
        }
        const slot = is<DispatchSlot>(chosen);
        if (slot && receiver !== null) {
            args.append(values.at(0));
        }
        const looped =
            arrow === null
                ? invocation.requiresExecutor
                : frame.link.layout.looped(frame.link.layout.bodies.closure(arrow));
        if (looped) {
            const loop = frame.loop;
            if (loop === null) {
                throw new Error("Missing selected executor");
            }
            args.append(loop);
        }
        if (receiver !== null && !localMethod && !slot) {
            args.append(values.at(0));
        }
        for (let i = start; i < values.count(); i += 1) {
            args.append(values.at(i));
        }
        if (is<DispatchSlot>(chosen)) {
            result = viewCall(frame, invocation, args, chosen);
        } else {
            const target = prepared.target;
            if (target === null) {
                throw new Error("Direct call without a prepared callee");
            }
            const callable =
                is<Callable>(chosen) && !prepared.direct ? member(frame.link.tree, target, "call") : target;
            result = invoke(frame.link.tree, callable, args);
        }
    }
    return callResult(reading, frame, call.invoke, result, invocation.fails);
}

export function machineList(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    row: ListAction,
): ExpressionId | Block | null {
    const action = row.action;
    if (is<Resize>(action)) {
        return changeLength(frame, call, values, action);
    }
    if (action.same(listLen)) {
        const value = values.at(0);
        return counted(frame.link, value);
    }
    if (action.same(listPop)) {
        return pop(frame, call, values);
    }
    if (action.same(listRemove)) {
        const origin = frame.body.site(call.invoke);
        return plainCall(frame, values, runtimeRemoveat, origin);
    }
    if (action.same(listAppend) || action.same(listAppendOwned)) {
        return append(frame, call, values, action.same(listAppendOwned));
    }
    if (action.same(listClear)) {
        const type = inputType(frame, call, 0);
        const element = frame.link.program.types.argument(type, 0);
        const list = values.at(0);
        if (!frame.link.layout.releasing.has(element)) {
            return method0(frame.link.tree, list, "clear");
        }
        const old = runtimeCall(frame.link, runtimeDrainlist, list);
        return removeContents(frame, call, old);
    }
    if (action.same(listReserve)) {
        const origin = frame.body.site(call.invoke);
        return plainCall(frame, values, runtimeReserveadditional, origin);
    }
    if (action.same(listPush)) {
        const origin = frame.body.site(call.invoke);
        return plainCall(frame, values, runtimeAppendone, origin);
    }
    if (action.same(listInsert)) {
        const place = values.at(0);
        const at = size(frame, call, values, 1);
        const item = values.at(2);
        return runtimeCall3(frame.link, runtimeInsertone, place, at, item);
    }
    return partCall(frame, call, values, runtimeExchangeat);
}

// All inputs have been evaluated. Reads of the fill borrow the same stable
// place in every iteration. The length changes only after a successful call.
function changeLength(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    action: Resize,
): ExpressionId | Block | null {
    const type = inputType(frame, call, 0);
    const element = frame.link.program.types.argument(type, 0);
    const plain = !frame.link.layout.releasing.has(element);
    if (plain && action.clone === null) {
        return listCall(frame, call, values, runtimeResizelist);
    }
    const list = values.at(0);
    const size = values.at(1);
    const desired = frame.temporary(size, false);
    const fill = values.at(2);
    const current = counted(frame.link, list);
    const grow = binary(frame.link.tree, operatorLess, current, desired);
    const item = nextElement(frame, action, fill);
    const push = runtimeCall2(frame.link, runtimeAppendone, list, item);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(push, true)));
    const block = frame.link.tree.block(body);
    frame.begin();
    frame.statement(new While(grow, block));
    const rest = runtimeCall2(frame.link, runtimeDetachafter, list, desired);
    const end = removeContents(frame, call, rest);
    if (end !== null) {
        frame.statement(new Evaluate(end, true));
    }
    return frame.end();
}

// The shared row already selected the closed clone and its executor effect.
// A throwing call has not produced an argument for appendone yet.
function nextElement(frame: mut<Frame>, action: Resize, fill: ExpressionId): ExpressionId {
    const clone = action.clone;
    if (clone === null) {
        return runtimeCall(frame.link, runtimeDuplicate, fill);
    }
    let inputs = new IdList<Expression>();
    const body = frame.link.layout.bodies.instance(clone);
    const loop = callerExecutor(frame.link.layout.selected.facts.needsExecutor(body), frame.loop);
    if (loop !== null) {
        inputs.append(loop);
    }
    const method = frame.link.names.methods.name(clone);
    if (method !== null) {
        const selected = member(frame.link.tree, fill, method);
        return invoke(frame.link.tree, selected, inputs);
    }
    const binding = frame.link.instance(clone);
    const callee = reference(frame.link.tree, binding);
    inputs.append(fill);
    return invoke(frame.link.tree, callee, inputs);
}

// The element of the storage that a generic body works on, as its declaration writes it.
function openElement(frame: Frame, node: Call<Use, Invocation>): TypeId | null {
    const caller = frame.body.id;
    if (frame.link.variables === null || !is<Id<InstanceKey>>(caller) || rowCount(node.inputs) === 0) {
        return null;
    }
    const first: borrow<Use> = rowAt(node.inputs, 0);
    const source = frame.link.names.families.source.expression(caller, first.expression);
    const carrier = source === null ? null : frame.link.program.types.carrier(source);
    return carrier === null ? null : carrier.element;
}

// Finish the expression through the same result slot and failure route used
// by the enclosing Call. The hidden executor fact belongs to the clone edge.
export function machineCall(
    frame: mut<Frame>,
    node: Call<Use, Invocation>,
    values: IdList<Expression>,
    target: MachineTarget,
    site: SourceSite,
): ExpressionId | Block | null {
    const call: borrow<Invocation> = node.target;
    const row = target.operation;
    if (is<Atomic>(row)) {
        return wordCall(frame, call, values, row, target.type);
    }
    if (is<Storage>(row) || is<Interior>(row)) {
        if (is<Storage>(row) && row.action.same(storageAllocate)) {
            return construct(frame, node, values, target);
        }
        if (is<Storage>(row)) {
            const element = openElement(frame, node);
            const action = storage(frame, target, values, site, element);
            if (row.action.same(storageEnd)) {
                const event = eventAt(frame.body, node.invoke);
                const replacement = outcomesAt(event, frame.contextAt(event)).replacement;
                const carrier = frame.link.program.types.carrier(target.type);
                if (replacement !== null && carrier !== null && frame.link.layout.releasing.has(carrier.element)) {
                    frame.removed = new RemovedRange(node.invoke, action);
                    return null;
                }
            }
            return action;
        }
        if (row.action.same(interiorEnclose)) {
            return construct(frame, node, values, target);
        }
        if (row.action.same(interiorOpen)) {
            const cell = values.at(0);
            return method0(frame.link.tree, cell, "opencell");
        }
        const address = plainCall(frame, values, interiorName(row), site);
        const grant = projection(target);
        if (grant === null) {
            throw new Error("Missing interior access projection");
        }
        return load(frame.link.tree, address, grant.mutable());
    }
    if (is<ListAction>(row)) {
        return machineList(frame, node, values, row);
    }
    if (is<SliceAction>(row)) {
        return part(frame, node, values);
    }
    if (is<ScalarUnit>(row)) {
        return scalar(frame, site, values, row);
    }
    if (is<ErrorAction>(row)) {
        const value = values.at(0);
        if (row.action.same(errorMessage)) {
            const message = member(frame.link.tree, value, "text");
            return method0(frame.link.tree, message, "copy");
        }
        const place = frame.link.place(site);
        return runtimeCall2(
            frame.link,
            row.action.same(errorNativeError) ? runtimeFromnative : runtimeMakefailure,
            value,
            place,
        );
    }
    const old = exchange(frame, call, values);
    const view = row.view;
    const point = node.invoke.node;
    // A test can narrow the new value. The old value keeps the type that the expression says.
    const whole = is<ExpressionRef>(point) && frame.body.expression(point).type.same(target.type);
    if (view === null || whole || view.same(target.type)) {
        return old;
    }
    if (absence(frame.link.program, view)) {
        frame.statement(new Evaluate(old, false));
        return frame.link.tree.addExpression(absent);
    }
    return armOut(frame.link, target.type, view, old);
}
