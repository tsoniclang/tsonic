import { kindBFloat16, kindChar } from "@types/domains/domains";
import { rowAt } from "@platform/list";
import { TextCall, Child } from "../../tree/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Interpolate } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

// The text of the parts from `first` on.
export function joinText(
    frame: mut<Frame>,
    source: Source,
    node: Interpolate<Use>,
    values: uint32[],
    first: uint32,
): uint32 {
    let call = new TextCall("Concat");
    for (let i: uint32 = first; i < values.len(); i += 1) {
        const piece = rowAt(node.parts, i);
        const kind = source.program.types.storageKind(source.body.expression(piece.expression).type);
        call.formats.push(kind.same(kindChar) ? "Character" : kind.same(kindBFloat16) ? "Brain" : "Of");
        call.arguments.push(new Child(values[i]));
    }
    return frame.add(move(call));
}
