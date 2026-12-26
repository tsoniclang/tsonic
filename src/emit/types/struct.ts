import { variant } from "./variant.js";
import { tagged } from "../../layout/union.js";
import type { Program } from "@program/rows/program";
import { fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { dataRecord, plainType } from "../../layout/shape.js";
import { Struct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function emitTypes(program: Program, layout: Layout): Struct[] {
    let declarations: Struct[] = [];
    for (const id of layout.structs) {
        if (tagged(program, id)) {
            declarations.add(variant(program, id));
            continue;
        }
        let declaration = new Struct(dataRecord(program, id) ?? new Type(`T${id.position}`));
        const fields = fieldRun(program, id);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field = fieldAt(program, id, i);
            const type = field.type;
            const scalar = plainType(program.types.kind(type));
            let value = scalar === null ? new Type(`T${type.position}`) : scalar;
            value.address = !field.content.owned();
            value.indirect = program.rows.shared(type);
            declaration.fields.add(value);
        }
        declarations.add(move(declaration));
    }
    return move(declarations);
}
