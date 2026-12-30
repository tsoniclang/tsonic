import { valueType } from "../types/typing.js";
import { list, typeValue, invoke0, type ExpressionId } from "../frame/expression.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import { kindArray } from "@types/domains/domains";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { TypeId } from "@types/rows/type-rows";

export function filled(frame: mut<Frame>, type: TypeId): ExpressionId {
    // Without elements no zero value of the element type is needed.
    const types = frame.link.program.types;
    const size = types.kind(type).same(kindArray) ? types.size(types.extent(type)) : null;
    if (size !== null && size === 0) {
        const nothing = new IdList<Expression>();
        return list(frame.link.tree, nothing);
    }
    const form = valueType(frame.link, type);
    const callee = typeValue(frame.link.tree, form);
    return invoke0(frame.link.tree, callee);
}
