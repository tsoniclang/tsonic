import type { ImplicitlyCopyable } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Construct, AppendRange, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";
import { rowCount, rowAt } from "@platform/list";
import {
    placeStep,
    typedSyntax,
    Syntax,
    Aggregate,
    Child,
    Allocate,
    DefaultValue,
    type Expression,
    Reference,
    FieldAccess,
} from "../../tree/expression.js";
import { kindArray, kindList } from "@types/domains/domains";
import { spanType, Type } from "../../tree/type.js";
import type { TypeId } from "@types/rows/type-rows";
import { itemSlot } from "../types/declared.js";

export function array(frame: mut<Frame>, source: Source, node: Construct<Use>, values: uint32[]): uint32 {
    const type = frame.type;
    let dense = type.listForm === "list";
    for (let i: uint32 = 0; dense && i < rowCount(node.parts); i += 1) {
        dense = is<Initializer<Use>>(rowAt(node.parts, i));
    }
    if (!type.listForm.isEmpty() && !dense) {
        let parts: string[] = [];
        let children: uint32[] = [];
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const spread = is<AppendRange<Use>>(rowAt(node.parts, i));
            parts.push((i === 0 ? "[" : ", ") + (spread ? ".. " : ""));
            const value = spread ? enumerate(frame, values[i]) : values[i];
            children.push(value);
        }
        parts.push(values.len() === 0 ? "[]" : "]");
        if (type.listForm === "slice") {
            parts[0] = ")" + parts[0];
            const elements = type.viewItem + "[]";
            frame.type = new Type(elements);
            const array = frame.add(typedSyntax("(", elements, move(parts), move(children)));
            frame.type = type;
            return frame.add(typedSyntax("", `Slice<${type.viewItem}>`, [".Restore(", ")"], [array]));
        }
        return frame.add(new Syntax(move(parts), move(children)));
    }
    if (type.fixedRows) {
        let parts: string[] = [`${type.keyword}.Create([`];
        let children: uint32[] = [];
        for (const value of values) {
            if (children.len() !== 0) {
                parts.push(", ");
            }
            children.push(value);
        }
        parts.push("])");
        return frame.add(new Syntax(move(parts), move(children)));
    }
    let result = new Aggregate(type);
    result.receiver = node.receiver.position;
    const id = source.body.binding(node.receiver).type;
    const kind = source.program.types.kind(id);
    if (kind.same(kindArray)) {
        const count = source.program.types.size(source.program.types.extent(id));
        if (count === null) {
            throw new Error("Array extent must be closed before emission");
        }
        result.extent = count;
    } else if (kind.same(kindList)) {
        result.extent = values.len();
    }
    for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
        const part = rowAt(node.parts, i);
        if (is<Initializer<Use>>(part)) {
            result.indices.push(part.position);
        }
        result.items.push(new Child(values[i]));
    }
    return frame.add(move(result));
}

export function enumerate(frame: mut<Frame>, collection: uint32): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.view) {
        return frame.add(new Syntax(["", ".ReadOnlySpan()"], [collection]));
    }
    if (!type.partAfter(false).isEmpty()) {
        return frame.add(new Syntax([type.partBefore(false), type.partAfter(false)], [collection]));
    }
    if (type.block && type.listForm.isEmpty()) {
        return frame.add(new Syntax(["", ".Part().ReadOnlySpan()"], [collection]));
    }
    return collection;
}

export function extentOf(frame: mut<Frame>, collection: uint32): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.listForm === "array") {
        return frame.add(new Syntax(["(uint)", ".Length"], [collection]));
    }
    if (type.listForm === "list") {
        return frame.add(new Syntax(["(uint)", ".Count"], [collection]));
    }
    if (type.fixedRows) {
        const before = "(uint)" + type.partBefore(false);
        return frame.add(new Syntax([before, type.partAfter(false) + ".Length"], [collection]));
    }
    return frame.add(new Syntax(["", ".Count()"], [collection]));
}

export function indexCast(frame: Frame, index: uint32): string {
    return frame.routine.expressionTypes[index].keyword === "uint" ? "" : "(uint)";
}

// The stored value of an element. Its type is the one that the container holds, such as Maybe<int>.
export function elementOf(frame: mut<Frame>, source: Source, collection: uint32, use: ElementUse): uint32 {
    const outer = frame.type;
    frame.type = itemSlot(source.layout.shapes, frame.scopes, frame.routine.expressionTypes[collection], use.element);
    const result = frame.add(elementAt(frame, collection, use));
    frame.type = outer;
    return result;
}

// Which element is read and how: with its type, moved out of its container, or as a place that can change.
export class ElementUse implements ImplicitlyCopyable {
    readonly index: uint32;
    readonly element: TypeId;
    readonly take: boolean;
    readonly writable: boolean;

    constructor(index: uint32, element: TypeId, take: boolean, writable: boolean) {
        this.index = index;
        this.element = element;
        this.take = take;
        this.writable = writable;
    }
}

function elementAt(frame: Frame, collection: uint32, use: ElementUse): Syntax {
    const index = use.index;
    const type = frame.routine.expressionTypes[collection];
    if (type.listForm === "list") {
        return new Syntax(["", "[(int)", "]"], [collection, index]);
    }
    if (type.listForm === "array") {
        return placeStep(["", "[(int)", "]"], [collection, index]);
    }
    const cast = indexCast(frame, index);
    if (use.take && type.fixedRows) {
        return new Syntax([`${type.keyword}.TakeAt(ref `, ", " + cast, ")"], [collection, index]);
    }
    if (use.take && type.block) {
        return new Syntax(["", ".TakeAt(" + cast, ")"], [collection, index]);
    }
    const writable = use.writable || type.writableView;
    if (!type.partAfter(writable).isEmpty()) {
        return placeStep([type.partBefore(writable), type.partAfter(writable) + "[(int)", "]"], [collection, index]);
    }
    return placeStep(["", ".Element(" + cast, ")"], [collection, index]);
}

export function beginAggregate(frame: mut<Frame>, source: Source, node: Construct<Use>): uint32 {
    const type = frame.type;
    if (type.indirect) {
        return frame.add(new Allocate(type));
    }
    const id = source.body.binding(node.receiver).type;
    const kind = source.program.types.kind(id);
    if (kind.same(kindArray)) {
        const count = source.program.types.size(source.program.types.extent(id));
        if (count === null) {
            throw new Error("Missing incremental array extent");
        }
        return frame.add(typedSyntax("", type.keyword, [`.Create(${count}U)`], []));
    }
    if (kind.same(kindList)) {
        if (type.listForm === "array") {
            const count = rowCount(node.parts);
            return frame.add(typedSyntax("new ", type.viewItem, [`[${count}]`], []));
        }
        let empty = new Aggregate(type);
        empty.receiver = node.receiver.position;
        empty.extent = 0;
        return frame.add(move(empty));
    }
    // A value whose fields stand in an object of its own needs that object before its first field.
    return frame.add(type.separate ? typedSyntax("new ", type.keyword, ["()"], []) : new DefaultValue());
}

export function sliceOf(frame: mut<Frame>, collection: uint32): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.view) {
        return collection;
    }
    const outer = frame.type;
    let view = new Type(`Slice<${type.viewItem}>`);
    view.view = true;
    view.viewItem = type.viewItem;
    frame.type = view;
    let result: uint32;
    if (type.listForm === "array") {
        const row: borrow<Expression> = frame.routine.expressions[collection];
        const base = is<Reference>(row) ? collection : frame.keep(collection);
        result = frame.add(typedSyntax("new ", view.keyword, ["(", ", (uint)", ".Length)"], [base, base]));
    } else if (!type.partAfter(false).isEmpty()) {
        const entry: borrow<Expression> = frame.routine.expressions[collection];
        const read = is<Reference>(entry) && (entry.constant || frame.routine.variables[entry.slot].mode === "in ");
        frame.type = spanType(type, type.viewItem, !read);
        result = frame.add(new Syntax([type.partBefore(!read), type.partAfter(!read)], [collection]));
    } else {
        result = frame.add(new Syntax(["", ".Part()"], [collection]));
    }
    frame.type = outer;
    return result;
}

// A list as the input that only reads it takes it: words.ReadPart() for a ReadOnlySpan<string>.
export function spanOf(frame: mut<Frame>, collection: uint32, slot: Type): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.view || !slot.stackOnly || slot.writableView || type.partAfter(false).isEmpty()) {
        return type.block ? sliceOf(frame, collection) : collection;
    }
    const outer = frame.type;
    const row: borrow<Expression> = frame.routine.expressions[collection];
    const place = is<Reference | FieldAccess>(row) || (is<Syntax>(row) && row.projection);
    const held = place ? collection : frame.keep(collection);
    frame.type = spanType(type, type.viewItem, false);
    const result = frame.add(new Syntax([type.partBefore(false), type.partAfter(false)], [held]));
    frame.type = outer;
    return result;
}
