import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { armType, retainedVariant } from "../../layout/shape.js";
import { armTag } from "../../layout/union.js";
import { Struct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    let name = new Type(`T${type.position}`);
    name.retained = retainedVariant(program, type);
    let result = new Struct(name);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        const tag = armTag(program, arm);
        if (tag === 0) continue;
        result.tags.add(tag);
        let field = armType(program, arm);
        field.erased = field.handle !== "" && layout.releasing.group(arm) !== null;
        result.fields.add(field);
    }
    return move(result);
}
