import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Verified } from "@core/bodies/verified";
import type { SharedStep } from "@core/storage/place";
import type { Run } from "../../tree/run.js";
import type { Forms } from "../types/typing.js";
import type { mut, uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { armPath, nullable, tagged } from "../../layout/union.js";
import { Projection, Tag, Builtin, type Expression, Optional } from "../../tree/expression.js";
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

export function projections(tree: mut<Tree>, forms: Forms, code: Verified, type: TypeId, step: SharedStep): Run<Projection> | null {

    if (!tagged(forms.program, type) || step.fields.count === 0) return null;
    const optional = nullable(forms.program, type);
    let fields = new IdList<Projection>();
    for (let i: uint32 = 0; i < step.fields.count; i += 1) {
        const field = code.body.rows.members.at(code.body.rows.pool.at(step.fields, i));
        const at = field.position;
        if (at === null || forms.program.rows.fieldsOf(field.member) === null) return null;
        const tag = new Tag(armPath(type, field.member), optional);
        fields.append(tree.projections.add(new Projection(tag, forms.layout.boxes.has(field.member), at)));
    }
    return tree.projections.run(fields);
}
