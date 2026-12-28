import type { Id } from "@base/identity/id";
import type { BuiltInTarget, Call } from "@core/operations/call";
import type { Find } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import { Error, type mut } from "@platform/core";
import { builtClear, builtCount, builtReserve, builtExclude, builtFound, builtGet, builtInclude, builtMap, builtPut, builtReplace,
    builtSet, builtTake } from "@types/builtins/operations";
import { kindMap } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { onlyArm } from "../../layout/union.js";
import { runtimeClearentries, runtimeClearmap, runtimeDrainmap, runtimeExcludekey, runtimeGetcopy, runtimeIncludekey, runtimeNeedentry, runtimeNothingleft,
    runtimePutentry, runtimePutplanned, runtimeTakeOption } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicOptional } from "../../tree/intrinsic.js";
import { absent } from "../../tree/literal.js";
import { operatorGreaterEqual, operatorIsNot } from "../../tree/operator.js";
import { Assign, Evaluate, Inferred, Protect, Variable } from "../../tree/statement.js";
import type { Type } from "../../tree/type.js";
import { runtimeCall, runtimeCall2 } from "../adapters/apply.js";
import { maybeValue, missingValue, someValue } from "../values/arm.js";
import { branch } from "../control/control.js";
import { planned, released } from "../releases/ending.js";
import { binary, type ExpressionId, integer, invoke0, method0, method1, method2, reference, take, typeValue } from "../frame/expression.js";
import { type Frame, Result } from "../frame/frame.js";
import type { Link } from "../frame/link.js";
import { give, input, operand, plainCall } from "../slots/operand.js";
import { placeValue } from "../values/place.js";
import type { Source } from "../frame/source.js";
import { typeOf1, valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// A method of the map with the inputs in their order.
function onMap(frame: mut<Frame>, source: Source, operation: Call, name: string): ExpressionId {
    const map = input(frame, source, operation, 0);
    if (operation.inputs.count === 1) return method0(frame.link.tree, map, name);
    const other = input(frame, source, operation, 1);
    if (operation.inputs.count === 2) return method1(frame.link.tree, map, name, other);
    const last = input(frame, source, operation, 2);
    return method2(frame.link.tree, map, name, other, last);
}

// entry >= 0
function present(link: mut<Link>, entry: ExpressionId): ExpressionId {
    const zero = integer(link.tree, 0);
    return binary(link.tree, operatorGreaterEqual, entry, zero);
}

// `kept is not None`
function filled(link: mut<Link>, kept: ExpressionId): ExpressionId {
    const none = link.tree.expressions.add(absent);
    return binary(link.tree, operatorIsNot, kept, none);
}

// Ends an optional without a value. Mojo wants an end on every path if the value has a planned release.
function ended(frame: mut<Frame>, kept: ExpressionId): void {
    const empty = take(frame.link.tree, kept);
    const nothing = runtimeCall(frame.link, runtimeNothingleft, empty);
    frame.statement(new Evaluate(nothing, true));
}

// The same for a value with a planned release:
//     var result: U
//     if kept is not None: result = U(takeoption(kept^))
//     else: nothingleft(kept^); result = U(None)
function emptied(frame: mut<Frame>, element: TypeId, to: TypeId, found: ExpressionId, type: Id<Type>): ExpressionId {
    const kept = frame.keep(found, type);
    const there = filled(frame.link, kept);
    const binding = frame.link.tree.bindings.add(new Binding(null));
    const union = valueType(frame.link, to);
    frame.statement(new Variable(binding, union, null));
    const target = reference(frame.link.tree, binding);
    const full = take(frame.link.tree, kept);
    const inner = runtimeCall(frame.link, runtimeTakeOption, full);
    const some = someValue(frame.link, element, to, inner);
    frame.enter();
    frame.statement(new Assign(target, some));
    const yes = frame.leave();
    frame.enter();
    ended(frame, kept);
    const missing = missingValue(frame.link, to);
    frame.statement(new Assign(target, missing));
    const no = frame.leave();
    branch(frame, there, yes, no);
    return take(frame.link.tree, target);
}

// The value of a map in the union that the operation gives, from an `Optional` of the value.
function given(frame: mut<Frame>, source: Source, operation: Call, map: TypeId, found: ExpressionId): ExpressionId {
    const element = source.program.types.argument(map, 1);
    const result = operation.result;
    if (result === null) throw new Error("Expected a map operation with a result");
    const to = source.slot(result).type;
    const only = onlyArm(source.program, to);
    if (only !== null && only.same(element) && !frame.link.layout.boxes.has(element)) return found;
    const inside = valueType(frame.link, element);
    const type = typeOf1(frame.link, intrinsicOptional, inside);
    if (frame.link.layout.releasing.has(element)) return emptied(frame, element, to, found, type);
    const kept = frame.keep(found, type);
    const there = filled(frame.link, kept);
    // Only the filled branch takes the previous entry.
    const value = method0(frame.link.tree, kept, "take");
    return maybeValue(frame, element, to, there, value);
}

// `putentry(m, k, v)`, or `putplanned` for values with a planned release.
function put(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, map: TypeId): ExpressionId | null {
    const value = source.program.types.argument(map, 1);
    if (!frame.link.layout.releasing.has(value)) return plainCall(frame, source, id, operation, runtimePutentry);
    if (planned(frame.link, value)) return plainCall(frame, source, id, operation, runtimePutplanned);
    change(frame, source, operation, map);
    return null;
}

function local(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Inferred(binding, value, false));
    return reference(frame.link.tree, binding);
}

// A hit keeps its original cell and the incoming value. End the old owner
// through the step traversal, then install once, including the failed end.
function change(frame: mut<Frame>, source: Source, operation: Call, map: TypeId): void {
    const value = source.program.types.argument(map, 1);
    const prepared = onMap(frame, source, operation, "prepare");
    const staged = local(frame, prepared);
    const there = filled(frame.link, staged);
    frame.enter();
    const taken = take(frame.link.tree, staged);
    const present = runtimeCall(frame.link, runtimeTakeOption, taken);
    const update = local(frame, present);
    const old = method0(frame.link.tree, update, "detach");
    const end = released(frame.link, value, old, frame.loop);
    frame.enter();
    frame.statement(new Evaluate(end, true));
    const body = frame.leave();
    frame.enter();
    const moved = take(frame.link.tree, update);
    const store = method0(frame.link.tree, moved, "install");
    frame.statement(new Evaluate(store, true));
    const always = frame.leave();
    const release = frame.link.tree.block(body);
    const install = frame.link.tree.block(always);
    frame.statement(new Protect(release, null, install));
    const yes = frame.leave();
    frame.enter();
    ended(frame, staged);
    const no = frame.leave();
    branch(frame, there, yes, no);
}

function clearEntries(frame: mut<Frame>, source: Source, operation: Call, type: TypeId): ExpressionId {
    const keyValue = source.program.types.kind(type).same(kindMap);
    const element = source.program.types.argument(type, keyValue ? 1 : 0);
    const place = input(frame, source, operation, 0);
    if (!frame.link.layout.releasing.has(element)) return runtimeCall(frame.link, runtimeClearentries, place);
    if (planned(frame.link, element)) return runtimeCall(frame.link, runtimeClearmap, place);
    const old = runtimeCall(frame.link, runtimeDrainmap, place);
    return released(frame.link, type, old, frame.loop);
}

// An operation of a map or a set.
export function mapCall(frame: mut<Frame>, source: Source, id: OperationId, operation: Call, target: BuiltInTarget): ExpressionId | null {
    const built = target.operation;
    if (built.same(builtCount)) return onMap(frame, source, operation, "count");
    if (built.same(builtReserve)) return onMap(frame, source, operation, "reserve");
    if (built.same(builtClear)) return clearEntries(frame, source, operation, target.type);
    if (built.same(builtMap) || built.same(builtSet)) {
        const type = valueType(frame.link, target.type);
        const callee = typeValue(frame.link.tree, type);
        return invoke0(frame.link.tree, callee);
    }
    if (built.same(builtFound)) {
        const entry = input(frame, source, operation, 0);
        return present(frame.link, entry);
    }
    if (built.same(builtInclude)) return plainCall(frame, source, id, operation, runtimeIncludekey);
    if (built.same(builtExclude)) return plainCall(frame, source, id, operation, runtimeExcludekey);
    if (built.same(builtPut)) return put(frame, source, id, operation, target.type);
    let found: ExpressionId | null = null;
    if (built.same(builtGet)) found = plainCall(frame, source, id, operation, runtimeGetcopy);
    if (built.same(builtTake)) found = onMap(frame, source, operation, "take");
    if (built.same(builtReplace)) found = onMap(frame, source, operation, "replace");
    if (found === null) throw new Error("An operation that does not belong here");
    return given(frame, source, operation, target.type, found);
}

// m.find(k), and needentry(m.find(k), place) if a missing key is a failure.
export function find(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Find): void {
    const map = placeValue(frame, source, operation.map);
    const key = operand(frame, source, operation.key);
    const entry = method1(frame.link.tree, map, "find", key);
    if (!operation.fails) return give(frame, source, variables, operation.result, new Result(entry, false));
    const place = frame.link.place(source.code.body.row(id).origin);
    const needed = runtimeCall2(frame.link, runtimeNeedentry, entry, place);
    give(frame, source, variables, operation.result, new Result(needed, false));
}
