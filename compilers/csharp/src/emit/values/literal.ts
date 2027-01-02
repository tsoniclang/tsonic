import { parameterNumber } from "./number.js";
import type { Literal } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import { absence } from "../../layout/union.js";
import { completeAt } from "../cleanup/entries.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { finishValue } from "../expressions/calls.js";
import { constantOperand } from "./constant.js";

// A literal stands where it is read. An absent value needs no home either.
export function writeLiteral(frame: mut<Frame>, source: Source, id: ExpressionRef, node: Literal): uint32 {
    const parameter = parameterNumber(frame, source, id);
    if (parameter !== null) {
        return parameter;
    }
    const value = constantOperand(source.layout.shapes, node.constant);
    if (value === null) {
        throw new Error("Unrepresentable selected literal");
    }
    const literal = frame.add(move(value));
    const install = node.install;
    if (install !== null && absence(source.program, source.body.expression(id).type)) {
        completeAt(frame, source, install);
        return literal;
    }
    return finishValue(frame, source, install, literal, "");
}
