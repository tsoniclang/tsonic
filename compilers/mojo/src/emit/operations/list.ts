import { IdList } from "@base/identity/list";
import type { Call } from "@core/bodies/expressions";
import { ExpressionRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { rowAt } from "@platform/list";
import type { SourceSite } from "@program/rows/program";
import type { Invocation } from "@program/targets/control/bodies";
import type { Use } from "@program/targets/control/events";
import { kindArray } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { runtimeCall, runtimeCalls } from "../adapters/apply.js";
import { devicePart } from "../adapters/slice.js";
import { plainInvoke, viewed } from "../adapters/view.js";
import { outcomesAt, eventAt } from "../frame/events.js";
import { binary, integer, method0 } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { RemovedRange } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { released } from "../releases/ending.js";
import { maybeValue } from "../values/arm.js";
import { onlyArm } from "../../layout/union.js";
import {
    runtimeAppendarray,
    runtimeAppendcopied,
    runtimeAppendlist,
    runtimePartfrom,
    runtimePartof,
    runtimePoplast,
    runtimeEnddetached,
} from "../../runtime/catalog.js";
import type { RuntimeName } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicInt, intrinsicLen } from "../../tree/intrinsic.js";
import { operatorNotEqual } from "../../tree/operator.js";

// Int(n) of the input at this position.
export function size(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    position: uint32,
): ExpressionId {
    const value = values.at(position);
    return plainInvoke(frame.link, intrinsicInt, value);
}

// `poplast(xs)`. The test is written if the result is no `Optional` of the element.
export function pop(frame: mut<Frame>, call: Call<Use, Invocation>, values: IdList<Expression>): ExpressionId {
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
export function listCall(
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
export function partCall(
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
        return partCall(frame, call, values, values.count() === 2 ? runtimePartfrom : runtimePartof);
    }
    const place = values.at(0);
    return viewed(frame.link, type, place);
}

// The elements of the last input go behind the others: copies of a slice, or the elements of an owner.
export function append(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    values: IdList<Expression>,
    owned: boolean,
): ExpressionId {
    const type = inputType(frame, call, 2);
    if (owned) {
        const array = frame.link.program.types.kind(type).same(kindArray);
        return listCall(frame, call, values, array ? runtimeAppendarray : runtimeAppendlist);
    }
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < 2; position += 1) {
        inputs.append(values.at(position));
    }
    const other = values.at(2);
    inputs.append(viewed(frame.link, type, other));
    return runtimeCalls(frame.link, runtimeAppendcopied, inputs);
}

export function removeContents(
    frame: mut<Frame>,
    call: Call<Use, Invocation>,
    rest: ExpressionId,
): ExpressionId | null {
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

export function inputType(frame: Frame, call: Call<Use, Invocation>, position: uint32): TypeId {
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
