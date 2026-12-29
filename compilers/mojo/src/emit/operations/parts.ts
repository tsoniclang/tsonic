import { pattern, type Pattern } from "@program/reads/pattern";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Constant } from "@core/storage/constant";
import type { OperationId } from "@core/operations/operation";
import { type NamedElement, type Parts, Unpack, UnpackList } from "@core/operations/parts";
import type { Taken } from "@core/storage/place";
import type { Run, BodyPool } from "@core/storage/run";
import type { Split } from "@core/operations/split";
import { Error, type ImplicitlyCopyable, is, type mut, type uint32 } from "@platform/core";
import { kindArray } from "@types/domains/domains";
import { ownedPassing, type TypeId } from "@types/rows/type-rows";
import { plainType } from "../../layout/shape.js";
import { onlyArm } from "../../layout/union.js";
import {
    runtimeEndgap,
    runtimeFirstpart,
    runtimeForget,
    runtimeSecondpart,
    runtimeSkippedfrom,
    runtimeSkippedof,
    runtimeSpentlist,
    runtimeSplitcheck,
    runtimeTailof,
    runtimeTakeelement,
    runtimeTakefrom,
} from "../../runtime/catalog.js";
import { type Expression, Reference, Subscript } from "../../tree/expression.js";
import { intrinsicUInt32 } from "../../tree/intrinsic.js";
import { operatorGreater } from "../../tree/operator.js";
import { Binding } from "../../tree/binding.js";
import { Destructure, Evaluate, Inferred } from "../../tree/statement.js";
import { runtimeCall, runtimeCall2, runtimeCalls } from "../adapters/apply.js";
import { maybeValue } from "../values/arm.js";
import { binary, type ExpressionId, integer, list, method0, reference } from "../frame/expression.js";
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
    if (is<Id<Constant>>(value)) {
        throw new Error("A constant is not taken apart");
    }
    return source.slot(value).type;
}

// One call consumes the receiver. The tuple never becomes an addressable owner.
function transfer(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    operation: Unpack,
    object: ExpressionId,
    name: string,
): void {
    const call = method0(frame.link.tree, object, name);
    let outputs = new IdList<Binding>();
    for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
        outputs.append(frame.link.tree.bindings.add(new Binding(null)));
    }
    if (outputs.count() === 1) {
        frame.statement(new Inferred(outputs.at(0), call, false));
    } else {
        const names = frame.link.tree.bindings.run(outputs);
        frame.statement(new Destructure(names, call));
    }
    for (let i: uint32 = 0; i < operation.parts.count; i += 1) {
        const slot = source.code.body.at(operation.parts, i);
        const row = source.slot(slot);
        const place = reference(frame.link.tree, outputs.at(i));
        const part = row.content.owned() ? movedOut(frame.link, row.type, place) : place;
        give(frame, source, variables, slot, new Result(part, false));
    }
}

// Plain fields are reads. A separate release plan still owns the shell.
function fields(frame: mut<Frame>, source: Source, variables: Variables, operation: Unpack): void {
    const type = typeOf(source, operation.value);
    const form = valueType(frame.link, type);
    const value = taken(frame, source, operation.value);
    const name = frame.link.gpu.device === null ? frame.link.names.methods.transfer(type) : null;
    if (name !== null) {
        return transfer(frame, source, variables, operation, value, name);
    }
    const object = frame.keep(value, form);
    // A register-passable callable is read by value. Its enclosing planned
    // record still has to be consumed once its parts have been handed off.
    let empties = frame.link.layout.releasing.has(type);
    for (let position: uint32 = 0; position < operation.parts.count; position += 1) {
        const slot = source.code.body.at(operation.parts, position);
        const spot = field(frame.link, source, new Spot(object, type, ownedPassing), position);
        const moves = spot.content.owned() && !still(source.program, spot.type);
        if (moves) {
            empties = true;
        }
        const part = moves ? runtimeCall(frame.link, runtimeTakefrom, spot.value) : spot.value;
        give(frame, source, variables, slot, new Result(part, false));
    }
    if (!empties) {
        return;
    }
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

    view(frame: mut<Frame>): ExpressionId {
        return viewed(frame.link, this.type, this.object);
    }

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
        if (!this.grows) {
            return item;
        }
        const count = counted(frame.link, this.object);
        const there = binary(frame.link.tree, operatorGreater, count, index);
        return maybeValue(frame, this.element, to, there, item);
    }

    // The object is empty now. Elements that are numbers are still in their places, and Mojo ends the object by itself.
    end(frame: mut<Frame>): void {
        if (this.plain) {
            return;
        }
        const gone = movedOut(frame.link, this.type, this.object);
        const end = runtimeCall(frame.link, this.grows ? runtimeSpentlist : runtimeForget, gone);
        frame.statement(new Evaluate(end, true));
    }
}

function namedAt(source: Source, named: Run<NamedElement, BodyPool>, position: uint32): NamedElement {
    return source.code.body.element(source.code.body.at(named, position));
}

// One run of symbolic intervals for the skipped items, then the optional tail.
// An open end is the actual count. Never expand an interval into individual indices.
function others(frame: mut<Frame>, source: Source, variables: Variables, ranges: Pattern, elements: Elements): void {
    let bounds = new IdList<Expression>();
    for (let i: uint32 = 0; i < ranges.count(); i += 1) {
        const row = ranges.at(i);
        const target = row.destination;
        const after = row.after;
        if (target === null) {
            // A named slot or an explicit skipped owner has its own end.
            if (
                (after !== null && after === row.first) ||
                elements.plain ||
                frame.link.layout.releasing.requiresPlan(elements.element)
            ) {
                continue;
            }
            let inputs = new IdList<Expression>();
            inputs.append(elements.view(frame));
            inputs.append(integer(frame.link.tree, row.first));
            if (after !== null) {
                inputs.append(integer(frame.link.tree, after));
            }
            const end = runtimeCalls(frame.link, runtimeEndgap, inputs);
            frame.statement(new Evaluate(end, true));
            continue;
        }
        if (after !== null && after !== row.first) {
            bounds.append(integer(frame.link.tree, row.first));
            bounds.append(integer(frame.link.tree, after));
        }
        if (i + 1 < ranges.count()) {
            const next = ranges.at(i + 1).destination;
            if (next !== null && next.same(target)) {
                continue;
            }
        }
        const view = elements.view(frame);
        const end = integer(frame.link.tree, row.first);
        let value: ExpressionId;
        if (after !== null) {
            const gaps = list(frame.link.tree, bounds);
            value = runtimeCall2(frame.link, runtimeSkippedof, view, gaps);
        } else if (bounds.count() === 0) {
            value = runtimeCall2(frame.link, runtimeTailof, view, end);
        } else {
            let inputs = new IdList<Expression>();
            inputs.append(view);
            inputs.append(list(frame.link.tree, bounds));
            inputs.append(end);
            value = runtimeCalls(frame.link, runtimeSkippedfrom, inputs);
        }
        give(frame, source, variables, target, new Result(value, false));
        bounds = new IdList<Expression>();
    }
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
    const ranges = pattern(source.code.body, frame.current);
    others(frame, source, variables, ranges, parts);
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
        inputs.append(frame.link.place(source.code.body.row(id).origin));
        const check = runtimeCalls(frame.link, runtimeSplitcheck, inputs);
        frame.statement(new Evaluate(check, true));
    }
    const low = runtimeCall2(frame.link, runtimeFirstpart, view, at);
    give(frame, source, variables, operation.first, new Result(low, false));
    const high = runtimeCall2(frame.link, runtimeSecondpart, view, at);
    give(frame, source, variables, operation.second, new Result(high, false));
}

export function takeApart(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    id: OperationId,
    operation: Parts,
): void {
    if (is<Unpack>(operation)) {
        return fields(frame, source, variables, operation);
    }
    if (is<UnpackList>(operation)) {
        return elements(frame, source, variables, operation);
    }
    if (operation.fails && frame.link.gpu.device !== null) {
        return deviceSplit(frame, source, variables, id, operation);
    }
    halves(frame, source, variables, id, operation);
}
