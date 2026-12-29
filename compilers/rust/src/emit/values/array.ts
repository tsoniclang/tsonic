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

export function array(frame: mut<Frame>, type: TypeId, parts: IdList<Expression>): ExpressionId {
    const fixed = frame.link.program.types.kind(type).same(kindArray);
    return frame.expression(new Vector(frame.link.tree.expressions.run(parts), fixed));
}

export function zeroArray(frame: mut<Frame>, row: Fill, type: TypeId): ExpressionId {
    const result = zeros(frame.link.tree, new Forms(frame.link.program, frame.link.layout), type, null);
    if (result === null) throw new Error("Missing selected Rust array representation");
    return result;
}
