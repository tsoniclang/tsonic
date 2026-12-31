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
} from "../../tree/expression.js";
import { kindArray, kindList } from "@types/domains/domains";
import { Type } from "../../tree/type.js";
import { spanType } from "../frame/bindings.js";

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
    if (!type.inlineStorage.isEmpty()) {
        return frame.add(new Syntax(["", ".ReadPart()"], [collection]));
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
    return frame.add(new Syntax(["", ".Count()"], [collection]));
}

export function indexCast(frame: Frame, index: uint32): string {
    return frame.routine.expressionTypes[index].keyword === "uint" ? "" : "(uint)";
}

export function elementOf(
    frame: mut<Frame>,
    collection: uint32,
    index: uint32,
    take: boolean,
    writable: boolean,
): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.listForm === "list") {
        return frame.add(new Syntax(["", "[(int)", "]"], [collection, index]));
    }
    if (type.listForm === "array") {
        return frame.add(placeStep(["", "[(int)", "]"], [collection, index]));
    }
    const cast = indexCast(frame, index);
    if (take && type.block) {
        return frame.add(new Syntax(["", ".TakeAt(" + cast, ")"], [collection, index]));
    }
    if (!type.inlineStorage.isEmpty()) {
        const member = writable || type.writableView ? ".Part()" : ".ReadPart()";
        return frame.add(placeStep(["", member + "[(int)", "]"], [collection, index]));
    }
    return frame.add(placeStep(["", ".Element(" + cast, ")"], [collection, index]));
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
    } else if (!type.inlineStorage.isEmpty()) {
        const entry: borrow<Expression> = frame.routine.expressions[collection];
        const read = is<Reference>(entry) && (entry.constant || frame.routine.variables[entry.slot].mode === "in ");
        frame.type = spanType(type, !read);
        result = frame.add(new Syntax(["", read ? ".ReadPart()" : ".Part()"], [collection]));
    } else {
        result = frame.add(new Syntax(["", ".Part()"], [collection]));
    }
    frame.type = outer;
    return result;
}
