import { className } from "../../layout/platform.js";
import type { Field } from "@core/storage/layout";
import { largePayload } from "../../layout/size.js";
import { variant } from "./variant.js";
import { tagged } from "../../layout/union.js";
import type { Program } from "@program/rows/program";
import { identity, fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { aggregateType, armType } from "../../layout/shape.js";
import { Struct, distinct } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function emitTypes(program: Program, layout: Layout): Struct[] {
    let declarations: Struct[] = [];
    for (const id of layout.structs) {
        if (tagged(program, id)) {
            declarations.push(variant(program, layout, id));
            continue;
        }
        let payload = identity(program, id)
            ? new Type(aggregateType(layout.shapes, id).keyword)
            : aggregateType(layout.shapes, id);
        if (identity(program, id) && largePayload(layout.shapes, id)) {
            payload.indirect = true;
            payload.separate = true;
        }
        let declaration = new Struct(payload);
        declaration.id = id.position;
        let names = new Set<string>();
        names.insert(payload.keyword);
        if (payload.separate) {
            names.insert("Fields");
            names.insert("data");
        }
        if (payload.storage()) {
            names.insert("Copy");
            names.insert("Take");
            names.insert("End");
            names.insert("Set");
        }
        const fields = fieldRun(program, id);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: Field = fieldAt(program, id, i);
            const type = field.type;
            let value = armType(layout.shapes, type);
            const descriptor = field.content.read() && tagged(program, type);
            if (descriptor) {
                value = new Type("global::Tsonic.Runtime.UnionLoan");
            }
            value.borrowed = field.content.read() && value.keyword === "global::Tsonic.Runtime.Binding";
            value.address =
                !(field.content.read() && value.scalar) &&
                !value.borrowed &&
                !descriptor &&
                !value.view &&
                !field.content.owned();
            declaration.names.push(distinct(field.name.isEmpty() ? `f${i}` : className(field.name), names));
            declaration.fields.push(value);
        }
        declarations.push(move(declaration));
    }
    return move(declarations);
}
