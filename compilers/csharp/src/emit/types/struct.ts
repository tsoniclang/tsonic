import { Id } from "@base/identity/id";
import type { Declaration } from "@names/declarations/declaration";
import { openField } from "../../layout/application.js";
import { siteOf } from "@program/targets/refusal";
import { comments } from "../comments.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Runtime } from "../../tree/catalog.js";
import { fieldSpelling } from "../../layout/platform.js";
import type { Field } from "@core/storage/layout";
import { largePayload } from "../../layout/size.js";
import { variant } from "./variant.js";
import { wholeUnion } from "../../layout/loan.js";
import { tagged } from "../../layout/union.js";
import type { Program } from "@program/rows/program";
import { identity, fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { aggregateType, armType } from "../../layout/shape.js";
import { Struct, distinct, reserveStorage } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function emitTypes(program: Program, layout: Layout, used: mut<Runtime>): Struct[] {
    let declarations: Struct[] = [];
    for (const id of layout.structs) {
        if (tagged(program, id)) {
            const union = variant(program, layout, id);
            used.declaration(union);
            declarations.push(move(union));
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
        const source = program.classLayout(id);
        if (source !== null) {
            declaration.notes = comments(program, siteOf(program, source.origin));
        }
        let names = new Set<string>();
        names.insert(payload.keyword);
        const family = layout.shapes.table.products.get(id.position);
        if (family !== null) {
            const origin = program.rows.declarationOrigin(new Id<Declaration>(family.owner));
            if (origin === null) {
                throw new Error("Missing the declaration of a generic type");
            }
            declaration.familyHome = program.site(origin).module.position;
            names.insert(family.stem);
            declaration.storageName = family.storageName;
            declaration.storageHome = family.storageHome;
            declaration.definition = family.stem + family.parameters(true);
            declaration.constraints = family.constraints();
            declaration.duplicate = family.primary !== id.position;
        }
        if (payload.separate) {
            names.insert("Fields");
            names.insert("data");
        }
        if (payload.storage()) {
            reserveStorage(names, payload.storageSuffix);
        }
        const fields = fieldRun(program, id);
        for (let i: uint32 = 0; i < fields.count; i += 1) {
            const field: Field = fieldAt(program, id, i);
            const origin = field.origin;
            if (origin !== null) {
                const notes = comments(program, siteOf(program, origin));
                if (notes.before.len() !== 0 || notes.after.len() !== 0) {
                    declaration.fieldNotes.set(i, move(notes));
                }
            }
            let value = fieldStorage(layout, id, i);
            if (family !== null) {
                value.parameter =
                    family.applied(
                        program,
                        layout.shapes.table.definitions,
                        openField(program, layout.shapes.table.definitions, id, i),
                        layout.shapes.table.products,
                    ) ?? "";
            }
            declaration.names.push(
                distinct(
                    field.name.isEmpty() ? `f${i}` : fieldSpelling(field.name, layout.shapes.table.styleNames),
                    names,
                ),
            );
            const member = layout.shapes.table.products.get(field.type.position);
            if (field.content.owned() && member !== null && member.storedIn.contains(id.position)) {
                declaration.storedFields.set(i, member.storageName);
            }
            declaration.fields.push(value);
        }
        used.declaration(declaration);
        declarations.push(move(declaration));
    }
    return move(declarations);
}

export function fieldStorage(layout: Layout, owner: TypeId, position: uint32): Type {
    const program: borrow<Program> = layout.shapes.program;
    const id = program.at(fieldRun(program, owner), position);
    const field = program.field(id);
    const type = field.type;
    let value = armType(layout.shapes, type);
    const descriptor =
        field.content.read() &&
        tagged(layout.shapes.program, type) &&
        !wholeUnion(layout.shapes.selected.unions.field(id));
    if (descriptor) {
        value = new Type("global::Tsonic.Runtime.UnionLoan");
    }
    value.borrowed = field.content.read() && value.keyword === "global::Tsonic.Runtime.Binding";
    value.address = !value.borrowed && !descriptor && !value.view && !field.content.owned();
    value.cell = layout.shapes.table.loanCells.contains(id.position);
    return value;
}
