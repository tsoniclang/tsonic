import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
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
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindArray } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import {
    runtimeAppendarray,
    runtimeBeginsuffix,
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
import { intrinsicInt, intrinsicLen, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorLess, operatorNotEqual } from "../../tree/operator.js";
import { Evaluate, type Statement, While } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCall3, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { released } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke, method0, reference } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { callerExecutor } from "../adapters/driver.js";
import { counted, plainInvoke, viewed } from "../adapters/view.js";
import { devicePart } from "../adapters/slice.js";
import { input, inputType, plainCall } from "../slots/operand.js";
import type { Source } from "../frame/source.js";

// Int(n) of the input at this position.
function size(frame: mut<Frame>, source: Source, operation: Call, position: uint32): ExpressionId {
    const value = input(frame, source, operation, position);
    return plainInvoke(frame.link, intrinsicInt, value);
}

// `poplast(xs)`. The test is written if the result is no `Optional` of the element.
function pop(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const element = source.program.types.argument(inputType(source, operation, 0), 0);
    const place = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) {
        throw new Error("Expected a result for pop");
    }
    const to = source.slot(result).type;
    const only = onlyArm(source.program, to);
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
function called(frame: mut<Frame>, source: Source, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) {
        inputs.append(input(frame, source, operation, position));
    }
    return runtimeCalls(frame.link, name, inputs);
}

// The same with the first input as a slice. The place in the source comes last if the function can fail.
function viewCall(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    operation: Call,
    name: RuntimeName,
): ExpressionId {
    let inputs = new IdList<Expression>();
    const type = inputType(source, operation, 0);
    const place = input(frame, source, operation, 0);
    inputs.append(viewed(frame.link, type, place));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) {
        inputs.append(input(frame, source, operation, position));
    }
    inputs.append(frame.link.place(source.code.body.row(id).origin));
    return runtimeCalls(frame.link, name, inputs);
}

// `partof(view, start, end, place)`, `partfrom(view, start, place)`, or all elements.
export function part(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    if (operation.inputs.count > 1 && frame.link.gpu.device !== null) {
        return devicePart(frame, source, id, operation);
    }
    if (operation.inputs.count > 1) {
        return viewCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimePartfrom : runtimePartof);
    }
    const place = input(frame, source, operation, 0);
    return viewed(frame.link, type, place);
}

// The elements of the last input go behind the others: copies of a slice, or the elements of an owner.
function append(frame: mut<Frame>, source: Source, operation: Call, owned: boolean): ExpressionId {
    const type = inputType(source, operation, 2);
    if (owned) {
        return called(
            frame,
            source,
            operation,
            source.program.types.kind(type).same(kindArray) ? runtimeAppendarray : runtimeAppendlist,
        );
    }
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < 2; position += 1) {
        inputs.append(input(frame, source, operation, position));
    }
    const other = input(frame, source, operation, 2);
    inputs.append(viewed(frame.link, type, other));
    return runtimeCalls(frame.link, runtimeAppendcopied, inputs);
}

// Keep the checked length and view reads at the original copying append.
export function beginSuffix(frame: mut<Frame>, source: Source, operation: Call): void {
    const list = input(frame, source, operation, 0);
    const room = input(frame, source, operation, 1);
    const other = input(frame, source, operation, 2);
    const view = viewed(frame.link, inputType(source, operation, 2), other);
    const value = runtimeCall3(frame.link, runtimeBeginsuffix, list, room, view);
    frame.statement(new Evaluate(value, true));
}

// The shared row already selected the closed clone and its executor effect.
// A throwing call has not produced an argument for appendone yet.
function nextElement(frame: mut<Frame>, action: Resize, fill: ExpressionId): ExpressionId {
    const clone = action.clone;
    if (clone === null) {
        return runtimeCall(frame.link, runtimeDuplicate, fill);
    }
    const binding = frame.link.instance(clone);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    const body = frame.link.layout.bodies.instance(clone);
    const loop = callerExecutor(frame.link.layout.selected.needsExecutor(body), frame.loop);
    if (loop !== null) {
        inputs.append(loop);
    }
    inputs.append(fill);
    return invoke(frame.link.tree, callee, inputs);
}

function endDetached(frame: mut<Frame>, type: TypeId, rest: ExpressionId): ExpressionId {
    if (frame.link.layout.releasing.has(type)) {
        return released(frame.link, type, rest, frame.loop);
    }
    return runtimeCall(frame.link, runtimeEnddetached, rest);
}

// All inputs have been evaluated. Reads of the fill borrow the same stable
// place in every iteration. The length changes only after a successful call.
function changeLength(frame: mut<Frame>, source: Source, call: Call, action: Resize): ExpressionId {
    const type = inputType(source, call, 0);
    const element = source.program.types.argument(type, 0);
    const plain = !frame.link.layout.releasing.has(element);
    if (plain && action.clone === null) {
        return called(frame, source, call, runtimeResizelist);
    }
    const list = input(frame, source, call, 0);
    const size = input(frame, source, call, 1);
    const width = frame.link.plain(intrinsicUInt32);
    const desired = frame.keep(size, width);
    const fill = input(frame, source, call, 2);
    const current = counted(frame.link, list);
    const grow = binary(frame.link.tree, operatorLess, current, desired);
    const item = nextElement(frame, action, fill);
    const push = runtimeCall2(frame.link, runtimeAppendone, list, item);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(push, true)));
    const block = frame.link.tree.block(body);
    frame.statement(new While(grow, block));
    const rest = runtimeCall2(frame.link, runtimeDetachafter, list, desired);
    return endDetached(frame, type, rest);
}

export function machineList(
    frame: mut<Frame>,
    source: Source,
    id: OperationId,
    call: Call,
    row: ListAction,
): ExpressionId {
    const action = row.action;
    if (is<Resize>(action)) {
        return changeLength(frame, source, call, action);
    }
    if (action.same(listLen)) {
        const value = input(frame, source, call, 0);
        return counted(frame.link, value);
    }
    if (action.same(listPop)) {
        return pop(frame, source, call);
    }
    if (action.same(listRemove)) {
        return plainCall(frame, source, id, call, runtimeRemoveat);
    }
    if (action.same(listAppend) || action.same(listAppendOwned)) {
        return append(frame, source, call, action.same(listAppendOwned));
    }
    if (action.same(listClear)) {
        const type = inputType(source, call, 0);
        const element = source.program.types.argument(type, 0);
        const list = input(frame, source, call, 0);
        if (!frame.link.layout.releasing.has(element)) {
            return method0(frame.link.tree, list, "clear");
        }
        const old = runtimeCall(frame.link, runtimeDrainlist, list);
        return endDetached(frame, type, old);
    }
    if (action.same(listReserve)) {
        return plainCall(frame, source, id, call, runtimeReserveadditional);
    }
    if (action.same(listPush)) {
        return plainCall(frame, source, id, call, runtimeAppendone);
    }
    if (action.same(listInsert)) {
        const place = input(frame, source, call, 0);
        const at = size(frame, source, call, 1);
        const item = input(frame, source, call, 2);
        return runtimeCall3(frame.link, runtimeInsertone, place, at, item);
    }
    return viewCall(frame, source, id, call, runtimeExchangeat);
}
