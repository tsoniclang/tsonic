import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { armPath, nullable, tagged } from "../../layout/union.js";
import { Builtin, type Expression, Optional } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

export function pack(tree: mut<Tree>, program: Program, union: TypeId, arm: TypeId, value: Id<Expression>): Id<Expression> {
    if (!tagged(program, union)) return tree.expressions.add(new Optional(value));
    let values = new IdList<Expression>();
    values.append(value);
    const args = tree.expressions.run(values);
    const payload = tree.expressions.add(new Builtin(armPath(union, arm), args, false));
    if (!nullable(program, union)) return payload;
    return tree.expressions.add(new Optional(payload));
}
