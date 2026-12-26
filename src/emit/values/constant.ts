import type { Id } from "@base/identity/id";
import { type ConstantId, ScalarConstant, TextConstant } from "@core/storage/constant";
import { is, type mut } from "@platform/core";
import type { Program } from "@program/rows/program";
import { scalarType } from "../../layout/shape.js";
import { type Expression, TextValue } from "../../tree/expression.js";
import { Literal } from "../../tree/literal.js";
import type { Tree } from "../../tree/tree.js";

export function constant(tree: mut<Tree>, program: Program, id: ConstantId): Id<Expression> | null {
    const row = program.rows.constants.at(id);
    if (is<TextConstant>(row)) return tree.expressions.add(new TextValue(row.value, true));
    if (!is<ScalarConstant>(row)) return null;
    const type = scalarType(row.value.kind);
    if (type === null) return null;
    return tree.expressions.add(new Literal(type, row.value.bits.high, row.value.bits.low));
}
