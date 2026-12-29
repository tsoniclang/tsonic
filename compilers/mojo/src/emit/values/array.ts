import { valueType } from "../types/typing.js";
import { typeValue,invoke0 } from "../frame/expression.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { TypeId } from "@types/rows/type-rows";

export function filled(frame: mut<Frame>, type: TypeId): ExpressionId {
    const form=valueType(frame.link,type);
const callee=typeValue(frame.link.tree,form);
return invoke0(frame.link.tree,callee);
}
