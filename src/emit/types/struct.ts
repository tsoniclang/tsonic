import type { Field } from "@core/storage/layout";
import { largePayload } from "../../layout/size.js";
import { variant } from "./variant.js";
import { tagged } from "../../layout/union.js";
import type { Program } from "@program/rows/program";
import { fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { aggregateType, armType } from "../../layout/shape.js";
import { Struct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function emitTypes(program: Program, layout: Layout): Struct[] {
    let declarations: Struct[] = [];
    for (const id of layout.structs) {
        if (tagged(program, id)) {
            declarations.add(variant(program, layout, id));
            continue;
        }
        let payload = program.rows.shared(id) ? new Type(`T${id.position}`) : aggregateType(layout.shapes, id);
        if (program.rows.shared(id) && largePayload(layout.shapes, id)) {
            payload.indirect = true;
            payload.separate = true;
        }
        let declaration = new Struct(payload);
        const fields = fieldRun(program, id);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: borrow<Field> = fieldAt(program, id, i);
            const type = field.type;
            let value = armType(layout.shapes, type);
            const descriptor = field.content.read() && tagged(program, type);
            if (descriptor) value = new Type("UnionLoan");
            value.borrowed = field.content.read() && value.keyword === "Binding";
            value.address = !(field.content.read() && value.scalar) && !value.borrowed && !descriptor && !value.view && !field.content.owned();
            value.erased = (value.handle !== "" || value.block || value.table) && layout.releasing.group(type) !== null;
            declaration.fields.add(value);
        }
        declarations.add(move(declaration));
    }
    return move(declarations);
}
