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
            children.push(values[i]);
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
