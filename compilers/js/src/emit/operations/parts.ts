import { IdList } from "@base/identity/list";
import type { NamedElement, Parts, UnpackList } from "@core/operations/parts";
import { partsOf, Unpack } from "@core/operations/parts";
import type { OperationId } from "@core/operations/operation";
import { pattern, type Pattern } from "@program/reads/pattern";
import type { BodyPool, Run } from "@core/storage/run";
import type { Slot, SlotId } from "@core/storage/slot";
import { Split } from "@core/operations/split";
import type { TypeId } from "@types/rows/type-rows";
import { Error, is, type ImplicitlyCopyable, type mut, type uint32 } from "@platform/core";
import { ArrayShape, ListShape } from "../../layout/model/shape.js";
import { runtimeDropBytes, runtimeGaps, runtimeLeaveOut, runtimeMakeBytes } from "../../runtime/catalog.js";
import { Choice, Element, type Expression } from "../../tree/expression.js";
import { intrinsicArrayFrom } from "../../tree/intrinsic.js";
import { operatorCoalesce, operatorLess } from "../../tree/operator.js";
import {
    binary,
    type ExpressionId,
    integer,
    intrinsic1,
    invoke,
    invoke1,
    list,
    member,
    nothing,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Homes } from "../slots/homes.js";
import { behind, fieldRow, operand, slotValue, Stored } from "../values/place.js";
import { give } from "../slots/result.js";
import { Whole } from "../values/slice.js";
import { faultSite, type Source } from "../frame/source.js";

// const one = make(); const a = one.a; const b = one.b;
function fields(frame: mut<Frame>, source: Source, homes: Homes, value: SlotId, parts: Run<Slot, BodyPool>): void {
    const type = source.slot(value).type;
    let object = slotValue(frame, source, value);
    let used: uint32 = 0;
    for (let position: uint32 = 0; position < parts.count; position += 1) {
        if (homes.read(source.code.body.at(parts, position))) {
            used += 1;
        }
    }
    if (used === 0) {
        frame.effect(object);
    }
    if (used > 1) {
        object = frame.keep(object, null);
    }
    for (let position: uint32 = 0; position < parts.count; position += 1) {
        const slot = source.code.body.at(parts, position);
        if (!homes.read(slot)) {
            continue;
        }
        const part = member(frame.link.tree, object, fieldRow(source, type, position).name);
        give(frame, source, homes, slot, new Stored(part, null));
    }
}

// An array or a list under a name, while its elements are given away.
class Elements implements ImplicitlyCopyable {
    readonly object: ExpressionId;
    readonly type: TypeId;
    // Whether it is a list, so that an element can be missing.
    readonly grows: boolean;
    // Whether the elements are in a `Uint8Array`. A list has it in the field `data`.
    readonly packed: boolean;

    constructor(source: Source, object: ExpressionId, type: TypeId) {
        const shape = source.layout.shapes.at(type);
        if (!is<ArrayShape | ListShape>(shape)) {
            throw new Error("Expected an array or a list");
        }
        this.object = object;
        this.type = type;
        this.packed = is<ListShape>(shape) ? shape.packed : shape.packed;
        this.grows = is<ListShape>(shape);
    }

    count(frame: mut<Frame>): ExpressionId {
        return member(frame.link.tree, this.object, this.grows && this.packed ? "count" : "length");
    }

    data(frame: mut<Frame>): ExpressionId {
        return this.grows && this.packed ? member(frame.link.tree, this.object, "data") : this.object;
    }

    // The element, or absence if a list does not have it.
    at(frame: mut<Frame>, position: uint32): ExpressionId {
        const data = this.data(frame);
        const index = integer(frame.link.tree, position);
        const item = frame.link.tree.expressions.add(new Element(data, index));
        if (!this.grows) {
            return item;
        }
        if (!this.packed) {
            const absent = nothing(frame.link.tree);
            return binary(frame.link.tree, operatorCoalesce, item, absent);
        }
        // Behind the count there can be old bytes.
        const again = integer(frame.link.tree, position);
        const count = this.count(frame);
        const there = binary(frame.link.tree, operatorLess, again, count);
        const none = nothing(frame.link.tree);
        return frame.link.tree.expressions.add(new Choice(there, item, none));
    }

    // The part from `start` on in an object of its own.
    private copied(frame: mut<Frame>, start: uint32): ExpressionId {
        const data = this.data(frame);
        const callee = member(frame.link.tree, data, "slice");
        let inputs = new IdList<Expression>();
        inputs.append(integer(frame.link.tree, start));
        if (this.grows && this.packed) {
            inputs.append(this.count(frame));
        }
        const part = invoke(frame.link.tree, callee, inputs);
        return this.packed ? frame.link.invoke1(runtimeMakeBytes, part) : part;
    }

    // A list of the elements from `start` on. It is the object itself, unless another owner can have that one too.
    rest(frame: mut<Frame>, source: Source, start: uint32): ExpressionId {
        const shape = source.layout.shapes.at(this.type);
        if (is<ArrayShape>(shape) && shape.half) {
            const take = member(frame.link.tree, this.object, "subarray");
            const begin = integer(frame.link.tree, start);
            const view = invoke1(frame.link.tree, take, begin);
            return intrinsic1(frame.link.tree, intrinsicArrayFrom, view);
        }
        if ((this.packed && !this.grows) || source.layout.fixed.fixed(this.type)) {
            return this.copied(frame, start);
        }
        if (start === 0) {
            return this.object;
        }
        let inputs = new IdList<Expression>();
        if (this.packed) {
            inputs.append(this.object);
            inputs.append(integer(frame.link.tree, start));
            const dropped = frame.link.invoke(runtimeDropBytes, inputs);
            frame.effect(dropped);
            return this.object;
        }
        inputs.append(integer(frame.link.tree, 0));
        inputs.append(integer(frame.link.tree, start));
        const callee = member(frame.link.tree, this.object, "splice");
        const removed = invoke(frame.link.tree, callee, inputs);
        frame.effect(removed);
        return this.object;
    }

    others(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, row: UnpackList): void {
        const spans = pattern(source.code.body, id);
        const skipped = spans.at(0).destination;
        const hasTail = spans.count() > row.named.count + 1;
        if (skipped !== null && homes.read(skipped)) {
            const known = positions(frame, spans, hasTail);
            let inputs = new IdList<Expression>();
            inputs.append(this.object);
            inputs.append(known);
            const kept = frame.link.invoke(hasTail ? runtimeGaps : runtimeLeaveOut, inputs);
            give(frame, source, homes, skipped, new Stored(kept, null));
        }
        if (!hasTail) {
            return;
        }
        const rest = spans.at(spans.count() - 1);
        const tail = rest.destination;
        if (tail === null || !homes.read(tail)) {
            return;
        }
        const value = this.rest(frame, source, rest.first);
        give(frame, source, homes, tail, new Stored(value, null));
    }
}

function namedAt(source: Source, named: Run<NamedElement, BodyPool>, position: uint32): NamedElement {
    return source.code.body.element(source.code.body.at(named, position));
}

// With a tail, gaps copies the bounded intervals before it. Without a tail,
// leaveOut compacts in place, excluding just the separators between gaps.
// Both helpers clip at the original length.
function positions(frame: mut<Frame>, spans: Pattern, hasTail: boolean): ExpressionId {
    let items = new IdList<Expression>();
    const count = hasTail ? spans.count() - 1 : spans.count();
    for (let i: uint32 = 0; i < count; i += 1) {
        const gap = spans.at(i);
        const after = gap.after;
        if (after === null || gap.destination === null) {
            continue;
        }
        if (!hasTail) {
            items.append(integer(frame.link.tree, after));
        } else {
            for (let index = gap.first; index < after; index += 1) {
                items.append(integer(frame.link.tree, index));
            }
        }
    }
    return list(frame.link.tree, items);
}

function elements(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, row: UnpackList): void {
    const value = row.value;
    const object = slotValue(frame, source, value);
    const known = new Elements(source, frame.keep(object, null), source.slot(value).type);
    const count = row.count;
    if (count !== null && homes.read(count)) {
        const length = known.count(frame);
        give(frame, source, homes, count, new Stored(length, null));
    }
    for (let next: uint32 = 0; next < row.named.count; next += 1) {
        const named = namedAt(source, row.named, next);
        if (!homes.read(named.slot)) {
            continue;
        }
        const item = known.at(frame, named.position);
        give(frame, source, homes, named.slot, new Stored(item, null));
    }
    known.others(frame, source, homes, id, row);
}

// checkPart(xs.length, 0, at, …); const low = { data: xs, start: 0, count: at }; const high = { … };
function halves(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Split): void {
    const loan = operation.source;
    const base = behind(frame, source, loan);
    const value = frame.keep(base, null);
    const cut = operand(frame, source, operation.at);
    const at = frame.keep(cut, null);
    const whole = new Whole(frame, source, source.slot(loan).type, value);
    if (operation.fails) {
        const zero = integer(frame.link.tree, 0);
        whole.check(frame, zero, at, faultSite(source, id, "Split"));
    }
    if (homes.read(operation.first)) {
        const first = whole.before(frame, at);
        give(frame, source, homes, operation.first, new Stored(first, null));
    }
    if (!homes.read(operation.second)) {
        return;
    }
    const second = whole.after(frame, at, null);
    give(frame, source, homes, operation.second, new Stored(second, null));
}

// Gives each part of a value to its slot. A part that nothing reads is left out.
export function takeApart(frame: mut<Frame>, source: Source, homes: Homes, id: OperationId, operation: Parts): void {
    if (is<Split>(operation)) {
        halves(frame, source, homes, id, operation);
        return;
    }
    if (is<Unpack>(operation)) {
        fields(frame, source, homes, partsOf(operation), operation.parts);
    } else {
        elements(frame, source, homes, id, operation);
    }
}
