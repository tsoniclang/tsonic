import { rowAt, rowCount } from "@platform/list";
import { AppendRange, Initializer } from "@core/bodies/expressions";
import { Aggregate, Child, Syntax } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { type Construct, Fill } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function array(frame: mut<Frame>, source: Source, node: Construct<Use> | Fill, values: uint32[]): uint32 {
    const type = frame.type;
    if (is<Fill>(node)) {
        let fill = new Aggregate(type);
        fill.fill = true;
        return frame.add(move(fill));
    }
    if (!type.listForm.isEmpty()) {
        let parts: string[] = [];
        let children: uint32[] = [];
        let fixed = type.listForm === "list";
        for (let i: uint32 = 0; i < rowCount(node.parts); i += 1) {
            const spread = is<AppendRange<Use>>(rowAt(node.parts, i));
            fixed = fixed && !spread;
            parts.push((i === 0 ? "[" : ", ") + (spread ? ".. " : ""));
            const value = spread ? enumerate(frame, values[i]) : values[i];
            children.push(value);
        }
        if (fixed && parts.len() !== 0) {
            parts[0] = `[with(capacity: ${values.len()}), `;
        }
        parts.push(values.len() === 0 ? "[]" : "]");
        return frame.add(new Syntax(move(parts), move(children)));
    }
    let result = new Aggregate(type);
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

export function elementOf(frame: mut<Frame>, collection: uint32, index: uint32, take: boolean): uint32 {
    const type = frame.routine.expressionTypes[collection];
    if (type.listForm === "array" || type.listForm === "list") {
        return frame.add(new Syntax(["", "[(int)", "]"], [collection, index]));
    }
    if (take && type.block) {
        return frame.add(new Syntax(["", ".TakeAt((uint)", ")"], [collection, index]));
    }
    if (!type.inlineStorage.isEmpty()) {
        const member = type.writableView ? ".Part()" : ".ReadPart()";
        return frame.add(new Syntax(["", member + "[(int)", "]"], [collection, index]));
    }
    return frame.add(new Syntax(["", ".Element((uint)", ")"], [collection, index]));
}
