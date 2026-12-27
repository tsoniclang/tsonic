import { IdList } from "@base/identity/list";
import type { ArrayBuild, ArrayFill } from "@core/operations/build";
import type { mut, uint32 } from "@platform/core";
import type { Expression } from "../../tree/expression.js";
import { type ExpressionId, invoke0, list, typeValue } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { taken } from "../slots/operand.js";
import type { Source } from "../frame/source.js";
import { valueType } from "../types/typing.js";

// [a, b, c]. The place where it is stored says whether it is an array or a list.
export function elements(frame: mut<Frame>, source: Source, operation: ArrayBuild): ExpressionId {
    let items = new IdList<Expression>();
    for (let position: uint32 = 0; position < operation.elements.count; position += 1) {
        const value = source.code.body.rows.taken.at(source.code.body.rows.pool.at(operation.elements, position));
        items.append(taken(frame, source, value));
    }
    return list(frame.link.tree, items);
}

// Array[T, N](). Every element has the zero value of its type.
export function filled(frame: mut<Frame>, operation: ArrayFill): ExpressionId {
    const type = valueType(frame.link, operation.type);
    const callee = typeValue(frame.link.tree, type);
    return invoke0(frame.link.tree, callee);
}
