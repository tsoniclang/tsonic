import { IdList } from "@base/identity/list";
import type { Call } from "@core/operations/call";
import { Append, AppendOwned, Clear, Insert, Len, type ListAction, Pop, Push, Remove, Reserve, Resize } from "@core/operations/machine";
import type { OperationId } from "@core/operations/operation";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { kindArray, kindMap, kindSet } from "@types/domains/domains";
import { builtAdd, builtAppend, builtAppendOwned, builtClear, builtCount, builtExchange, type BuiltIn, builtInsert, builtPart,
    builtPartToChange, builtPop, builtRemove, builtReserve, builtResize } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { runtimeAppendarray, runtimeBeginsuffix, runtimeAppendone, runtimeInsertone, runtimeAppendcopied, runtimeAppendlist, runtimeClearentries, runtimeClearmap,
    runtimeClearplanned, runtimeDrainlist, runtimeDrainmap, runtimeExchangeat, type RuntimeName, runtimePartfrom, runtimePartof, runtimePoplast,
    runtimeDetachafter, runtimeDuplicate, runtimeEnddetached, runtimeReserveadditional, runtimeRemoveat, runtimeResizecut, runtimeResizelist, runtimeResizeplanned } from "../../runtime/catalog.js";
import type { Expression } from "../../tree/expression.js";
import { intrinsicInt, intrinsicLen, intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorLess, operatorNotEqual } from "../../tree/operator.js";
import { Evaluate, type Statement, While } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCall3, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { planned, released } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke, method0, method1, reference } from "../frame/expression.js";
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

// Whether it is a map or a set.
function table(source: Source, type: TypeId): boolean { return source.program.types.kind(type).same(kindMap) || source.program.types.kind(type).same(kindSet); }

// UInt32(len(xs)), or m.count() for a map.
function count(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const keyed = table(source, inputType(source, operation, 0));
    const value = input(frame, source, operation, 0);
    if (keyed) return method0(frame.link.tree, value, "count");
    return counted(frame.link, value);
}

// `poplast(xs)`. The test is written if the result is no `Optional` of the element.
function pop(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const element = source.program.types.argument(inputType(source, operation, 0), 0);
    const place = input(frame, source, operation, 0);
    const result = operation.result;
    if (result === null) throw new Error("Expected a result for pop");
    const to = source.slot(result).type;
    const only = onlyArm(source.program, to);
    if (only !== null && only.same(element) && !frame.link.layout.boxes.has(element)) return runtimeCall(frame.link, runtimePoplast, place);
    const length = plainInvoke(frame.link, intrinsicLen, place);
    const zero = integer(frame.link.tree, 0);
    const there = binary(frame.link.tree, operatorNotEqual, length, zero);
    const last = method0(frame.link.tree, place, "pop");
    return maybeValue(frame, element, to, there, last);
}

// `xs.clear()`. Elements with a planned release end one by one, and those that come back to their type by steps.
function clear(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const keyed = table(source, type);
    const element = source.program.types.argument(type, source.program.types.kind(type).same(kindMap) ? 1 : 0);
    const place = input(frame, source, operation, 0);
    if (!frame.link.layout.releasing.has(element)) return keyed ? runtimeCall(frame.link, runtimeClearentries, place) : method0(frame.link.tree, place, "clear");
    if (planned(frame.link, element)) return runtimeCall(frame.link, keyed ? runtimeClearmap : runtimeClearplanned, place);
    const old = runtimeCall(frame.link, keyed ? runtimeDrainmap : runtimeDrainlist, place);
    return released(frame.link, type, old, frame.loop);
}

function resize(frame: mut<Frame>, source: Source, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const element = source.program.types.argument(type, 0);
    const plain = !frame.link.layout.releasing.has(element);
    if (plain || planned(frame.link, element)) return called(frame, source, operation, plain ? runtimeResizelist : runtimeResizeplanned);
    const rest = called(frame, source, operation, runtimeResizecut);
    return released(frame.link, type, rest, frame.loop);
}

// The runtime function with the inputs in their order.
function called(frame: mut<Frame>, source: Source, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    return runtimeCalls(frame.link, name, inputs);
}

// The same with the first input as a slice. The place in the source comes last if the function can fail.
function viewCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, name: RuntimeName): ExpressionId {
    let inputs = new IdList<Expression>();
    const type = inputType(source, operation, 0);
    const place = input(frame, source, operation, 0);
    inputs.append(viewed(frame.link, type, place));
    for (let position: uint32 = 1; position < operation.inputs.count; position += 1) inputs.append(input(frame, source, operation, position));
    inputs.append(frame.link.place(source.code.body.row(id).origin));
    return runtimeCalls(frame.link, name, inputs);
}

// `partof(view, start, end, place)`, `partfrom(view, start, place)`, or all elements.
export function part(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    if (operation.inputs.count > 1 && frame.link.gpu.device !== null) return devicePart(frame, source, id, operation);
    if (operation.inputs.count > 1) return viewCall(frame, source, id, operation, operation.inputs.count === 2 ? runtimePartfrom : runtimePartof);
    const place = input(frame, source, operation, 0);
    return viewed(frame.link, type, place);
}

// The elements of the last input go behind the others: copies of a slice, or the elements of an owner.
function append(frame: mut<Frame>, source: Source, operation: Call, owned: boolean): ExpressionId {
    const type = inputType(source, operation, 2);
    if (owned) return called(frame, source, operation, source.program.types.kind(type).same(kindArray) ? runtimeAppendarray : runtimeAppendlist);
    let inputs = new IdList<Expression>();
    for (let position: uint32 = 0; position < 2; position += 1) inputs.append(input(frame, source, operation, position));
    const other = input(frame, source, operation, 2);
    inputs.append(viewed(frame.link, type, other));
    return runtimeCalls(frame.link, runtimeAppendcopied, inputs);
}

// An operation of an array, a list or a slice.
export function listCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, built: BuiltIn): ExpressionId {
    if (built.same(builtCount)) return count(frame, source, operation);
    if (built.same(builtPop)) return pop(frame, source, operation);
    if (built.same(builtRemove)) return plainCall(frame, source, id, operation, runtimeRemoveat);
    if (built.same(builtExchange)) return viewCall(frame, source, id, operation, runtimeExchangeat);
    if (built.same(builtClear)) return clear(frame, source, operation);
    if (built.same(builtResize)) return resize(frame, source, operation);
    if (built.same(builtPart) || built.same(builtPartToChange)) return part(frame, source, id, operation);
    if (built.same(builtAppend) || built.same(builtAppendOwned)) return append(frame, source, operation, built.same(builtAppendOwned));
    const list = input(frame, source, operation, 0);
    if (built.same(builtReserve)) {
        const room = table(source, inputType(source, operation, 0)) ? input(frame, source, operation, 1) : size(frame, source, operation, 1);
        return method1(frame.link.tree, list, "reserve", room);
    }
    if (built.same(builtInsert)) {
        const at = size(frame, source, operation, 1);
        const value = input(frame, source, operation, 2);
        return runtimeCall3(frame.link, runtimeInsertone, list, at, value);
    }
    if (!built.same(builtAdd)) throw new Error("An operation that does not belong here");
    return addItem(frame, source, operation, list);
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

function addItem(frame: mut<Frame>, source: Source, operation: Call, list: ExpressionId): ExpressionId {
    const value = input(frame, source, operation, 1);
    return runtimeCall2(frame.link, runtimeAppendone, list, value);
}

// The shared row already selected the closed clone and its executor effect.
// A throwing call has not produced an argument for appendone yet.
function nextElement(frame: mut<Frame>, action: ListAction, fill: ExpressionId, needsExecutor: boolean): ExpressionId {
    const clone = action.clone;
    if (clone === null) return runtimeCall(frame.link, runtimeDuplicate, fill);
    const binding = frame.link.instance(clone);
    const callee = reference(frame.link.tree, binding);
    let inputs = new IdList<Expression>();
    const loop = callerExecutor(needsExecutor, frame.loop);
    if (loop !== null) inputs.append(loop);
    inputs.append(fill);
    return invoke(frame.link.tree, callee, inputs);
}

function endDetached(frame: mut<Frame>, type: TypeId, rest: ExpressionId): ExpressionId {
    if (frame.link.layout.releasing.has(type)) return released(frame.link, type, rest, frame.loop);
    return runtimeCall(frame.link, runtimeEnddetached, rest);
}

// All inputs have been evaluated. Reads of the fill borrow the same stable
// place in every iteration. The length changes only after a successful call.
function changeLength(frame: mut<Frame>, source: Source, call: Call, action: ListAction, needsExecutor: boolean): ExpressionId {
    const type = inputType(source, call, 0);
    const list = input(frame, source, call, 0);
    if (is<Clear>(action.action)) {
        const old = runtimeCall(frame.link, runtimeDrainlist, list);
        return endDetached(frame, type, old);
    }
    const size = input(frame, source, call, 1);
    const width = frame.link.plain(intrinsicUInt32);
    const desired = frame.keep(size, width);
    const fill = input(frame, source, call, 2);
    const current = counted(frame.link, list);
    const grow = binary(frame.link.tree, operatorLess, current, desired);
    const item = nextElement(frame, action, fill, needsExecutor);
    const push = runtimeCall2(frame.link, runtimeAppendone, list, item);
    let body = new IdList<Statement>();
    body.append(frame.link.tree.addStatement(new Evaluate(push, true)));
    const block = frame.link.tree.block(body);
    frame.statement(new While(grow, block));
    const rest = runtimeCall2(frame.link, runtimeDetachafter, list, desired);
    return endDetached(frame, type, rest);
}

export function machineList(frame: mut<Frame>, source: Source, id: OperationId, call: Call, row: ListAction, needsExecutor: boolean): ExpressionId {
    const action = row.action;
    if (is<Len>(action)) return count(frame, source, call);
    if (is<Pop>(action)) return pop(frame, source, call);
    if (is<Remove>(action)) return plainCall(frame, source, id, call, runtimeRemoveat);
    if (is<Append>(action) || is<AppendOwned>(action)) return append(frame, source, call, is<AppendOwned>(action));
    if (is<Clear>(action) || is<Resize>(action)) return changeLength(frame, source, call, row, needsExecutor);
    if (is<Reserve>(action)) return plainCall(frame, source, id, call, runtimeReserveadditional);
    if (is<Push>(action)) return plainCall(frame, source, id, call, runtimeAppendone);
    if (is<Insert>(action)) {
        const place = input(frame, source, call, 0);
        const at = size(frame, source, call, 1);
        const item = input(frame, source, call, 2);
        return runtimeCall3(frame.link, runtimeInsertone, place, at, item);
    }
    return viewCall(frame, source, id, call, runtimeExchangeat);
}
