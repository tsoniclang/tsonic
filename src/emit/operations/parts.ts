import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Constant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import { type NamedElement, type Parts, Unpack, UnpackList } from "@core/operations/parts";
import type { Taken } from "@core/storage/place";
import type { Run } from "@core/storage/run";
import type { Split } from "@core/operations/split";
import { Error, type ImplicitlyCopyable, is, move, type mut, type uint32 } from "@platform/core";
import { kindArray } from "@types/domains/domains";
import { ownedPassing, type TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { onlyArm } from "../../layout/union.js";
import { runtimeFirstpart, runtimeForget, runtimeSecondpart, runtimeSkippedfrom, runtimeSkippedof, runtimeSpentlist, runtimeSplitcheck,
    runtimeTailof, runtimeTakeelement, runtimeTakefrom } from "../../runtime/catalog.js";
import { type Expression, Reference, Subscript } from "../../tree/expression.js";
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorGreater } from "../../tree/operator.js";
import { Evaluate } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { binary, type ExpressionId, integer, list } from "../frame/expression.js";
import { type Frame, literal, Result } from "../frame/frame.js";
import { counted, viewed } from "../adapters/view.js";
import { deviceSplit } from "../adapters/slice.js";
import { movedOut, still } from "../slots/moved.js";
import { give, operand, taken } from "../slots/operand.js";
import { field, Spot } from "../values/place.js";
import type { Source } from "../frame/source.js";
import { contentType, valueType } from "../types/typing.js";
import type { Variables } from "../slots/variable.js";

// The type of what the operation takes apart. No constant is taken apart.
function typeOf(source: Source, value: Taken): TypeId {
    if (is<Id<Constant>>(value)) throw new Error("A constant is not taken apart");
    return source.slot(value).type;
}

// var one = value; a = takefrom(one.a); b = takefrom(one.b); forget(one^). If all parts are numbers, they are read, and nothing is moved.
function fields(frame: mut<Frame>, source: Source, variables: Variables, operation: Unpack): void {
    const type = typeOf(source, operation.value);
    const form = valueType(frame.link, type);
    const value = taken(frame, source, operation.value);
    const object = frame.keep(value, form);
    let empties = false;
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const slot = source.code.body.rows.pool.at(operation.parts, position);
        const spot = field(frame.link, source, new Spot(object, type, ownedPassing), position);
        const moves = spot.content.owned() && !still(source.program, spot.type);
        if (moves) empties = true;
        const part = moves ? runtimeCall(frame.link, runtimeTakefrom, spot.value) : spot.value;
        give(frame, source, variables, slot, new Result(part, false));
    }
    if (!empties) return;
    const gone = movedOut(frame.link, type, object);
    const end = runtimeCall(frame.link, runtimeForget, gone);
    frame.statement(new Evaluate(end, true));
}

// An array or a list under a name, while its elements are given away.
class Elements implements ImplicitlyCopyable {
    readonly object: ExpressionId;
    readonly type: TypeId;
    readonly element: TypeId;
    // Whether it is a list, so that an element can be missing.
    readonly grows: boolean;
    // Whether the places keep their values, because the elements are numbers.
    readonly plain: boolean;

    constructor(source: Source, object: ExpressionId, type: TypeId) {
        this.object = object;
        this.type = type;
        this.element = source.program.types.argument(type, 0);
        this.grows = !source.program.types.kind(type).same(kindArray);
        this.plain = plainType(source.program, this.element);
    }

    view(frame: mut<Frame>): ExpressionId { return viewed(frame.link, this.type, this.object); }

    // The element, or absence if a list does not have it. `to` is the type of what gets it.
    at(frame: mut<Frame>, source: Source, position: uint32, to: TypeId): ExpressionId {
        const index = integer(frame.link.tree, position);
        const only = onlyArm(source.program, to);
        if (this.grows && only !== null && only.same(this.element) && !frame.link.layout.boxes.has(only)) {
            const view = this.view(frame);
            return runtimeCall2(frame.link, runtimeTakeelement, view, index);
        }
        const place = frame.link.tree.expressions.add(new Subscript(this.object, index));
        const item = this.plain ? place : runtimeCall(frame.link, runtimeTakefrom, place);
        if (!this.grows) return item;
        const count = counted(frame.link, this.object);
        const there = binary(frame.link.tree, operatorGreater, count, index);
        return maybeValue(frame, this.element, to, there, item);
    }

    // The object is empty now. Elements that are numbers are still in their places, and Mojo ends the object by itself.
    end(frame: mut<Frame>): void {
        if (this.plain) return;
        const gone = movedOut(frame.link, this.type, this.object);
        const end = runtimeCall(frame.link, this.grows ? runtimeSpentlist : runtimeForget, gone);
        frame.statement(new Evaluate(end, true));
    }
}

// The positions before `width` without a name.
function gaps(frame: mut<Frame>, source: Source, operation: UnpackList): IdList<Expression> {
    let items = new IdList<Expression>();
    let start: uint32 = 0;
    for (let next: uint32 = 0; next < operation.named.count; next += 1) {
        const position = namedAt(source, operation.named, next).position;
        for (let gap = start; gap < position; gap += 1) items.append(integer(frame.link.tree, gap));
        start = position + 1;
    }
    for (let gap = start; gap < operation.width; gap += 1) items.append(integer(frame.link.tree, gap));
    return move(items);
}

function namedAt(source: Source, named: Run<NamedElement>, position: uint32): NamedElement {
    return source.code.body.rows.elements.at(source.code.body.rows.pool.at(named, position));
}

// The elements without a name: `skippedof(view, [1])` and `tailof(view, width)`.
function others(frame: mut<Frame>, source: Source, variables: Variables, operation: UnpackList, elements: Elements): void {
    const skipped = operation.others.skipped;
    const tail = operation.others.tail;
    if (skipped !== null) {
        const items = gaps(frame, source, operation);
        const none = items.count() === 0;
        const at = list(frame.link.tree, items);
        const view = elements.view(frame);
        let value = runtimeCall2(frame.link, runtimeSkippedof, view, at);
        if (tail === null) value = beyond(frame, operation.width, view, none ? null : at);
        give(frame, source, variables, skipped, new Result(value, false));
    }
    if (tail === null) return;
    const width = integer(frame.link.tree, operation.width);
    const view = elements.view(frame);
    const value = runtimeCall2(frame.link, runtimeTailof, view, width);
    give(frame, source, variables, tail, new Result(value, false));
}

// Without a rest those behind the last position are skipped too.
function beyond(frame: mut<Frame>, width: uint32, view: ExpressionId, at: ExpressionId | null): ExpressionId {
    const start = integer(frame.link.tree, width);
    if (at === null) return runtimeCall2(frame.link, runtimeTailof, view, start);
    let inputs = new IdList<Expression>();
    inputs.append(view);
    inputs.append(at);
    inputs.append(start);
    return runtimeCalls(frame.link, runtimeSkippedfrom, inputs);
}

function elements(frame: mut<Frame>, source: Source, variables: Variables, operation: UnpackList): void {
    const type = typeOf(source, operation.value);
    const form = valueType(frame.link, type);
    const value = taken(frame, source, operation.value);
    const object = frame.keep(value, form);
    const parts = new Elements(source, object, type);
    const count = operation.count;
    if (count !== null) {
        const length = counted(frame.link, object);
        give(frame, source, variables, count, new Result(length, false));
    }
    for (let position: uint32 = 0; position < operation.named.count; position += 1) {
        const row = namedAt(source, operation.named, position);
        const item = parts.at(frame, source, row.position, source.slot(row.slot).type);
        give(frame, source, variables, row.slot, new Result(item, false));
    }
    others(frame, source, variables, operation, parts);
    parts.end(frame);
}

// splitcheck(at, UInt32(len(xs)), place); low = firstpart(xs, at); high = secondpart(xs, at)
function halves(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Split): void {
    const type = typeOf(source, operation.source);
    const value = taken(frame, source, operation.source);
    const both = viewed(frame.link, type, value);
    const half = source.slot(operation.first);
    const form = contentType(frame.link, half.type, half.content);
    const view = frame.keep(both, form);
    let at = operand(frame, source, operation.at);
    if (!literal(frame.link.tree, at) && !is<Reference>(frame.link.tree.expressions.at(at))) {
        const number = frame.link.plain(intrinsicUInt32);
        at = frame.keep(at, number);
    }
    if (operation.fails) {
        let inputs = new IdList<Expression>();
        inputs.append(at);
        inputs.append(counted(frame.link, view));
        inputs.append(frame.link.place(source.code.body.rows.operations.at(id).origin));
        const check = runtimeCalls(frame.link, runtimeSplitcheck, inputs);
        frame.statement(new Evaluate(check, true));
    }
    const low = runtimeCall2(frame.link, runtimeFirstpart, view, at);
    give(frame, source, variables, operation.first, new Result(low, false));
    const high = runtimeCall2(frame.link, runtimeSecondpart, view, at);
    give(frame, source, variables, operation.second, new Result(high, false));
}

export function takeApart(frame: mut<Frame>, source: Source, variables: Variables, id: OperationId, operation: Parts): void {
    if (is<Unpack>(operation)) return fields(frame, source, variables, operation);
    if (is<UnpackList>(operation)) return elements(frame, source, variables, operation);
    if (operation.fails && frame.link.gpu.device !== null) return deviceSplit(frame, source, variables, id, operation);
    halves(frame, source, variables, id, operation);
}
