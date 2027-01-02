import type { Generics } from "../../layout/generic/classes.js";
import type { Layout } from "../../layout/layout.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { kindInt32, kindString, kindUInt32 } from "@types/domains/domains";
import { optionalPayload } from "@program/types/type-contents";
import { armTag } from "../../layout/union.js";
import type { Adapter } from "../../tree/binding.js";

export function failureTags(layout: Layout, kind: TypeId, code: TypeId, row: mut<Adapter>): boolean {
    const program: borrow<Program> = layout.shapes.program;
    const generics: borrow<Generics> = layout.shapes.table.generics;
    const present = optionalPayload(program, kind);
    if (present === null || !program.types.kind(present).same(kindUInt32)) {
        return false;
    }
    let number: uint32 = 0;
    let text: uint32 = 0;
    for (let i: uint32 = 0; i < program.types.memberCount(code); i += 1) {
        const arm = program.types.member(code, i);
        if (program.types.kind(arm).same(kindInt32)) {
            number = armTag(program, generics, code, arm);
        }
        if (program.types.kind(arm).same(kindString)) {
            text = armTag(program, generics, code, arm);
        }
    }
    if (number === 0 || text === 0) {
        return false;
    }
    row.values.push(number);
    row.values.push(text);
    return true;
}
