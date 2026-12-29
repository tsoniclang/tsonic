import { Syntax } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Interpolate } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

export function joinText(frame: mut<Frame>, source: Source, node: Interpolate<Use>, values: uint32[]): uint32 {
    let parts: string[] = [];
    for (let i: uint32 = 0; i < values.len(); i += 1) {
        const type = frame.routine.expressionTypes[values[i]];
        const prefix = i === 0 ? "" : " + ";
        parts.push(type.keyword === "string" ? prefix : prefix + "global::Tsonic.Runtime.Number.Text(");
        if (i > 0 && frame.routine.expressionTypes[values[i - 1]].keyword !== "string") {
            parts[i] = ")" + parts[i];
        }
    }
    const count = values.len();
    parts.push(count === 0 ? "\"\"" : frame.routine.expressionTypes[values[count - 1]].keyword === "string" ? "" : ")");
    let children: uint32[] = [];
    for (const item of values) {
        children.push(item);
    }
    return frame.add(new Syntax(move(parts), move(children)));
}
