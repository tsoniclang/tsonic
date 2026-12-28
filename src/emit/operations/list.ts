import { IdList } from "@base/identity/list";
import { type BuiltInTarget, Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import { appends, type BuiltIn, builtAdd, builtAppendOwned, builtClear, builtCount, builtExchange, builtInsert, builtPart, builtPartToChange, builtPop, builtRemove, builtReserve, builtResize } from "@types/builtins/operations";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, move, type mut } from "@platform/core";
import { ListShape } from "../../layout/model/shape.js";
import { runtimeAddByte, runtimeAppendAll, runtimeAppendBytes, runtimeBounds, runtimeClearBytes, runtimeInsertByte, runtimePopByte, runtimeRemoveByte, runtimeReserveBytes, runtimeResizeBytes,
    runtimeResizeList } from "../../runtime/catalog.js";
import { Assign, Choice, Element, type Expression } from "../../tree/expression.js";
import { operatorGreaterEqual } from "../../tree/operator.js";
import { binary, type ExpressionId, integer, member, invokeMember, nothing } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { copierOf } from "../adapters/helper.js";
import { released, releaser } from "../releases/release.js";
import { countOf, sliceOf, Whole } from "../values/slice.js";
import { faultSite, type Source } from "../frame/source.js";
import { inUnion } from "../values/union.js";

// Whether the operation uses the list or another input more than once.
export function reusesList(operation: BuiltIn): boolean {
    return operation.same(builtPop) || operation.same(builtRemove) || operation.same(builtExchange) || lends(operation) || appends(operation);
}

function lends(operation: BuiltIn): boolean { return operation.same(builtPart) || operation.same(builtPartToChange); }

// The inputs without the list.
function others(inputs: IdList<Expression>): IdList<Expression> {
    let result = new IdList<Expression>();
    result.append(inputs.at(1));
    return move(result);
}

// Fails outside of the list. Then: list.splice(index, 1)[0]
export function remove(frame: mut<Frame>, source: Source, id: OperationId, packed: boolean, inputs: IdList<Expression>, used: boolean): ExpressionId {
    const list = inputs.at(0);
    const index = inputs.at(1);
    const count = member(frame.link.tree, list, packed ? "count" : "length");
    const outside = binary(frame.link.tree, operatorGreaterEqual, index, count);
    frame.fault(outside, runtimeBounds, faultSite(source, id, "Remove"));
    if (packed) return frame.link.invoke(runtimeRemoveByte, inputs);
    let part = others(inputs);
    part.append(integer(frame.link.tree, 1));
    const removed = invokeMember(frame.link.tree, list, "splice", part);
    if (!used) return removed;
    const zero = integer(frame.link.tree, 0);
    return frame.link.tree.expressions.add(new Element(removed, zero));
}

function clear(frame: mut<Frame>, source: Source, type: TypeId, list: ExpressionId): ExpressionId {
    if (source.layout.releasing.has(type)) return released(frame.link, source.program, source.layout, type, list);
    const count = member(frame.link.tree, list, "length");
    const zero = integer(frame.link.tree, 0);
    return frame.link.tree.expressions.add(new Assign(count, zero));
}

// resizeList(list, count, value, copy, release)
function resize(frame: mut<Frame>, source: Source, element: TypeId, inputs: IdList<Expression>): ExpressionId {
    const copy = copierOf(frame.link, source.layout, element);
    const release = releaser(frame.link, source.program, source.layout, element);
    let all = new IdList<Expression>();
    all.append(inputs.at(0));
    all.append(inputs.at(1));
    all.append(inputs.at(2));
    all.append(copy);
    all.append(release);
    return frame.link.invoke(runtimeResizeList, all);
}

function ofBytes(frame: mut<Frame>, operation: BuiltIn, inputs: IdList<Expression>): ExpressionId {
    if (operation.same(builtAdd)) return frame.link.invoke(runtimeAddByte, inputs);
    if (operation.same(builtInsert)) return frame.link.invoke(runtimeInsertByte, inputs);
    if (operation.same(builtPop)) return frame.link.invoke(runtimePopByte, inputs);
    if (operation.same(builtClear)) return frame.link.invoke(runtimeClearBytes, inputs);
    if (operation.same(builtReserve)) return frame.link.invoke(runtimeReserveBytes, inputs);
    if (operation.same(builtResize)) return frame.link.invoke(runtimeResizeBytes, inputs);
    throw new Error("Unknown operation of a list");
}

// Byte storage can reserve the supplied space for later items of the literal.
export function append(frame: mut<Frame>, source: Source, target: BuiltInTarget, inputs: IdList<Expression>, given: TypeId): ExpressionId {
    const shape = source.layout.shapes.at(target.type);
    if (!is<ListShape>(shape)) throw new Error("Expected a list");
    const whole = new Whole(frame, source, given, inputs.at(2));
    let all = whole.behind(frame, inputs.at(0));
    if (shape.packed) {
        all.append(inputs.at(1));
        return frame.link.invoke(runtimeAppendBytes, all);
    }
    const owned = target.operation.same(builtAppendOwned);
    all.append(owned ? nothing(frame.link.tree) : copierOf(frame.link, source.layout, shape.element));
    return frame.link.invoke(runtimeAppendAll, all);
}

// The call of an operation of an array, a list or a slice of this type, or null if nothing is left to do.
export function listCall(frame: mut<Frame>, source: Source, id: OperationId, target: BuiltInTarget, inputs: IdList<Expression>, used: boolean): ExpressionId | null {
    const type = target.type;
    const operation: BuiltIn = target.operation;
    if (lends(operation)) return sliceOf(frame, source, id, type, inputs);
    if (operation.same(builtCount)) return countOf(frame, source, type, inputs.at(0));
    if (operation.same(builtExchange)) {
        const whole = new Whole(frame, source, type, inputs.at(0));
        return whole.exchange(frame, inputs.at(1), inputs.at(2), faultSite(source, id, "Exchange"));
    }
    const shape = source.layout.shapes.at(type);
    if (!is<ListShape>(shape)) throw new Error("Expected a list");
    if (operation.same(builtRemove)) return remove(frame, source, id, shape.packed, inputs, used);
    if (shape.packed) return ofBytes(frame, operation, inputs);
    const list = inputs.at(0);
    if (operation.same(builtAdd)) {
        const added = others(inputs);
        return invokeMember(frame.link.tree, list, "push", added);
    }
    if (operation.same(builtInsert)) {
        const zero = integer(frame.link.tree, 0);
        let changed = new IdList<Expression>();
        changed.append(inputs.at(1));
        changed.append(zero);
        changed.append(inputs.at(2));
        return invokeMember(frame.link.tree, list, "splice", changed);
    }
    if (operation.same(builtPop)) {
        const last = invokeMember(frame.link.tree, list, "pop", new IdList<Expression>());
        if (!used) return last;
        const call = source.code.body.row(id).operation;
        if (!is<Call>(call)) throw new Error("Expected a list call");
        const result = call.result;
        const union = result === null ? null : source.slot(result).type;
        const present = union !== null && source.layout.shapes.encloses(union, shape.element)
            ? inUnion(frame.link.tree, source.layout, union, shape.element, last) : last;
        const count = member(frame.link.tree, list, "length");
        const empty = nothing(frame.link.tree);
        return frame.link.tree.expressions.add(new Choice(count, present, empty));
    }
    if (operation.same(builtClear)) return clear(frame, source, type, list);
    if (operation.same(builtResize)) return resize(frame, source, shape.element, inputs);
    if (!operation.same(builtReserve)) throw new Error("Unknown operation of a list");
    // JavaScript has no such operation. What computes the inputs still runs.
    frame.effect(list);
    frame.effect(inputs.at(1));
    return null;
}
