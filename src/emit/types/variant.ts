import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { armType, aggregateType } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import { Struct } from "../../tree/item.js";

export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    let result = new Struct(aggregateType(layout.shapes, type));
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const armIndex = armTag(program, arm);
        if (armIndex === 0) continue;
        result.tags.add(armIndex);
        let field = armType(layout.shapes, arm);
        field.erased = (field.handle !== "" || field.block || field.table) && layout.releasing.group(arm) !== null;
        result.fields.add(field);
    }
    return move(result);
}
