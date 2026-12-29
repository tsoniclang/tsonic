import type { Source } from "../frame/source.js";
import { kindArray } from "@types/domains/domains";
import { Error } from "@platform/core";
import { Vector } from "../../tree/expression.js";
import { Forms } from "../types/typing.js";
import { zeros } from "./constant.js";

import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Fill } from "@core/bodies/expressions";
import type { TypeId } from "@types/rows/type-rows";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";

export function array(frame: mut<Frame>, page: Source, type: TypeId, parts: IdList<Expression>): ExpressionId {
    const fixed = page.program.types.kind(type).same(kindArray);
    const literal = new Vector(frame.tree.expressions.run(parts), fixed);
    return frame.expression(literal);
}

export function zeroArray(frame: mut<Frame>, page: Source, row: Fill, type: TypeId): ExpressionId {
    const result = zeros(frame.tree, new Forms(page.program, page.layout), type, null);
    if (result === null) {
        throw new Error("Missing selected Rust array representation");
    }
    return result;
}
