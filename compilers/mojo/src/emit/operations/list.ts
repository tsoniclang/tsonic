import { member, binary, type ExpressionId, integer, invoke, method0, reference } from "../frame/expression.js";
import { released } from "../releases/ending.js";
import { RemovedRange, type Frame } from "../frame/frame.js";
import { outcomesAt, eventAt } from "../frame/events.js";
import type { SourceSite } from "@program/rows/program";
import { type borrow, Error, is, type mut, type uint32 } from "@platform/core";
import type { Call } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { ExpressionRef } from "@core/bodies/structure";
import { rowAt } from "@platform/list";
import type { Invocation } from "@program/targets/control/bodies";
import { IdList } from "@base/identity/list";
import {
    listAppend,
    listAppendOwned,
    listClear,
    listInsert,
    listLen,
    type ListAction,
    listPop,
    listPush,
    listRemove,
    listReserve,
    Resize,
} from "@core/operations/machine";
import { kindArray } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import {
    runtimeAppendarray,
    runtimeAppendone,
    runtimeInsertone,
    runtimeAppendcopied,
    runtimeAppendlist,
    runtimeDrainlist,
    runtimeExchangeat,
    type RuntimeName,
    runtimePartfrom,
    runtimePartof,
    runtimePoplast,
    runtimeDetachafter,
    runtimeDuplicate,
    runtimeEnddetached,
    runtimeReserveadditional,
    runtimeRemoveat,
    runtimeResizelist,
} from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicInt, intrinsicLen } from "../../tree/intrinsic.js";
import { operatorLess, operatorNotEqual } from "../../tree/operator.js";
import { Evaluate, type Statement, While } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCall3, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { callerExecutor } from "../adapters/driver.js";
import { counted, plainInvoke, viewed } from "../adapters/view.js";
import { devicePart } from "../adapters/slice.js";

// Int(n) of the input at this position.
function size(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    position: uint32,
): ExpressionId {
    const value = values.at(position);
    return plainInvoke(frame.link, intrinsicInt, value);
}

// `poplast(xs)`. The test is written if the result is no `Optional` of the element.
function pop(frame: mut<Frame>, call: Call<Use, Invocation>, values: IdList<Expression>): ExpressionId {
    const element = frame.link.program.types.argument(inputType(frame, call, 0), 0);
    const place = values.at(0);
    const node = call.invoke.node;
    if (!is<ExpressionRef>(node)) {
        throw new Error("List result outside a selected expression");
    }
    const to = frame.body.expression(node).type;
    const only = onlyArm(frame.link.program, to);
    if (only !== null && only.same(element) && !frame.link.layout.boxes.has(element)) {
        return runtimeCall(frame.link, runtimePoplast, place);
    }
    const length = plainInvoke(frame.link, intrinsicLen, place);
    const zero = integer(frame.link.tree, 0);
    const there = binary(frame.link.tree, operatorNotEqual, length, zero);
    const last = method0(frame.link.tree, place, "pop");
    return maybeValue(frame, element, to, there, last);
}

// The runtime function with the inputs in their order.
function called(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    name: RuntimeName,
): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < values.count(); position += 1) {
        inputs.append(values.at(position));
    }
    return runtimeCalls(frame.link, name, inputs);
}

// The same with the first input as a slice. The place in the source comes last if the function can fail.
function viewCall(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    name: RuntimeName,
): ExpressionId {
    let inputs = new IdList<Expression>();
    const type = inputType(frame, call, 0);
    const place = values.at(0);
    inputs.append(viewed(frame.link, type, place));
    for (let position: uint32 = 1; position < values.count(); position += 1) {
        inputs.append(values.at(position));
    }
    inputs.append(frame.link.place(eventAt(frame.body, call.invoke).site));
    return runtimeCalls(frame.link, name, inputs);
}

// `partof(view, start, end, place)`, `partfrom(view, start, place)`, or all elements.
export function part(frame: mut<Frame>, call: Call<Use, Invocation>, values: IdList<Expression>): ExpressionId {
    const type = inputType(frame, call, 0);
    if (values.count() > 1 && frame.link.inDevice()) {
        const origin = eventAt(frame.body, call.invoke).site;
        return devicePart(frame, type, values, origin);
    }
    if (values.count() > 1) {
        return viewCall(frame, call, values, values.count() === 2 ? runtimePartfrom : runtimePartof);
    }
    const place = values.at(0);
    return viewed(frame.link, type, place);
}

// The elements of the last input go behind the others: copies of a slice, or the elements of an owner.
function append(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    owned: boolean,
): ExpressionId {
    const type = inputType(frame, call, 2);
    if (owned) {
        const array = frame.link.program.types.kind(type).same(kindArray);
        return called(frame, call, values, array ? runtimeAppendarray : runtimeAppendlist);
    }
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < 2; position += 1) {
        inputs.append(values.at(position));
    }
    const other = values.at(2);
    inputs.append(viewed(frame.link, type, other));
    return runtimeCalls(frame.link, runtimeAppendcopied, inputs);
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

function removeContents(frame: mut<Frame>, call: Call<Use, Invocation>, rest: ExpressionId): ExpressionId | null {
    const event = eventAt(frame.body, call.invoke);
    const key = outcomesAt(event, frame.contextAt(event)).replacement;
    const type = inputType(frame, call, 0);
    const element = frame.link.program.types.argument(type, 0);
    if (key === null || !frame.link.layout.releasing.has(element)) {
        return runtimeCall(frame.link, runtimeEnddetached, rest);
    }
    const action = released(frame.link, type, rest, frame.loop);
    frame.removed = new RemovedRange(call.invoke, action);
    return null;
}

// All inputs have been evaluated. Reads of the fill borrow the same stable
// place in every iteration. The length changes only after a successful call.
function changeLength(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    action: Resize,
): ExpressionId | null {
    const type = inputType(frame, call, 0);
    const element = frame.link.program.types.argument(type, 0);
    const plain = !frame.link.layout.releasing.has(element);
    if (plain && action.clone === null) {
        return called(frame, call, values, runtimeResizelist);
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
    frame.statement(new While(grow, block));
    const rest = runtimeCall2(frame.link, runtimeDetachafter, list, desired);
    return removeContents(frame, call, rest);
}

export function machineList(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    row: ListAction,
): ExpressionId | null {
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
        const origin = eventAt(frame.body, call.invoke).site;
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
        const origin = eventAt(frame.body, call.invoke).site;
        return plainCall(frame, values, runtimeReserveadditional, origin);
    }
    if (action.same(listPush)) {
        const origin = eventAt(frame.body, call.invoke).site;
        return plainCall(frame, values, runtimeAppendone, origin);
    }
    if (action.same(listInsert)) {
        const place = values.at(0);
        const at = size(frame, call, values, 1);
        const item = values.at(2);
        return runtimeCall3(frame.link, runtimeInsertone, place, at, item);
    }
    return viewCall(frame, call, values, runtimeExchangeat);
}

function inputType(frame: Frame, call: Call<Use, Invocation>, position: uint32): TypeId {
    const receiver: borrow<Use | null> = call.receiver;
    if (receiver !== null && position === 0) {
        return frame.body.expression(receiver.expression).type;
    }
    const input = rowAt(call.inputs, receiver === null ? position : position - 1);
    return frame.body.expression(input.expression).type;
}
export function plainCall(
    frame: mut<Frame>,
    values: IdList<Expression>,
    name: RuntimeName,
    site: SourceSite,
): ExpressionId {
    let args = new IdList<Expression>();
    for (let i: uint32 = 0; i < values.count(); i += 1) {
        args.append(values.at(i));
    }
    if (name.placed) {
        args.append(frame.link.place(site));
    }
    return runtimeCalls(frame.link, name, args);
}
