import type { Literal } from "@core/bodies/expressions";
import type { ExpressionRef } from "@core/bodies/structure";
import { SymbolicLiteral } from "@program/targets/control/events";
import { absence } from "../../layout/union.js";
import { completeAt } from "../cleanup/entries.js";
import { finishValue } from "../expressions/calls.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { constantValue } from "./symbolic.js";

// A literal stands where it is read. An absent value needs no home either.
export function writeLiteral(
    frame: mut<Frame>,
    source: Source,
    id: ExpressionRef,
    node: Literal | SymbolicLiteral,
): uint32 {
    const literal = constantValue(frame, source, is<SymbolicLiteral>(node) ? node : node.constant);
    const install = node.install;
    if (install !== null && absence(source.program, source.body.expression(id).type)) {
        completeAt(frame, source, install);
        return literal;
    }
    return finishValue(frame, source, install, literal, "");
}
