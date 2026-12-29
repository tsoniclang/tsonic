import { design } from "../../../design.js";
import type { Join } from "@core/operations/build";
import { type mut } from "@platform/core";
import { type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { type Source } from "../frame/source.js";

export function joined(frame: mut<Frame>, source: Source, operation: Join): ExpressionId {
    design();
}
