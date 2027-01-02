import { Head } from "../../layout/generic/heads.js";
import { kindNominal } from "@types/domains/domains";
import { type Routine } from "../../tree/routine.js";
import { formEnd } from "../cleanup/form.js";
import { siteOf } from "@program/targets/refusal";
import { comments } from "../comments.js";
import { type TypeId } from "@types/rows/type-rows";
import { constraints } from "../../layout/generic/bounds.js";
import { type GenericForm } from "../../layout/generic/classes.js";
import { Root, Scopes, Written } from "../../layout/scopes.js";
import { declaredField } from "./declared.js";
import type { Runtime } from "../../tree/catalog.js";
import { fieldSpelling } from "../../layout/platform.js";
import type { Field } from "@core/storage/layout";
import { largePayload, type Shapes } from "../../layout/size.js";
import { variant } from "./variant.js";
import { tagged } from "../../layout/union.js";
import type { Program } from "@program/rows/program";
import { identity, fieldAt, fieldRun } from "../../layout/class.js";
import type { Layout } from "../../layout/layout.js";
import { aggregateType } from "../../layout/typing.js";
import { Struct, distinct, reserveStorage } from "../../tree/item.js";
import { Type } from "../../tree/type.js";

export function emitTypes(program: Program, layout: Layout, used: mut<Runtime>): Struct[] {
    let declarations: Struct[] = [];
    const members = applications(layout);
    let written = new Set<uint32>();
    for (const id of layout.structs) {
        const number = layout.shapes.table.generics.number(id);
        if (number !== null && !written.insert(number)) {
            continue;
        }
        if (tagged(program, id)) {
            const union = variant(program, layout, id, number === null ? [] : members[number]);
            const end: borrow<Routine | null> = union.end;
            used.pending = used.pending || (end !== null && end.stepped);
            used.declaration(union);
            declarations.push(move(union));
            continue;
        }
        const form: borrow<GenericForm | null> = layout.shapes.table.generics.form(id);
        const native = aggregateType(layout.shapes, id);
        const definition = form === null ? native.keyword : layout.shapes.table.generics.definition(form);
        let payload = identity(program, id) ? new Type(definition) : native.named(definition);
        payload.product = native.product;
        payload.moveOnly = form === null ? native.moveOnly : form.flags.moveOnly;
        if (identity(program, id) && largePayload(layout.shapes, id)) {
            payload.indirect = true;
            payload.separate = true;
        }
        let declaration = new Struct(payload);
        declaration.id = id.position;
        declaration.constructs = program.types.kind(id).same(kindNominal);
        const source = program.classLayout(id);
        if (source !== null) {
            declaration.notes = comments(program, siteOf(program, source.origin));
        }
        let names = new Set<string>();
        names.insert(payload.keyword);
        const head: borrow<Head | null> = form === null ? null : layout.shapes.table.generics.head(form);
        const around = form === null ? null : layout.shapes.table.generics.headNumber(form);
        let scopes = new Scopes(new Root(form === null ? null : form.own, around, null, ""));
        if (form !== null && head !== null) {
            names.insert(form.stem);
            declaration.home = formHome(program, layout.shapes, id);
            declaration.stem = form.stem;
            declaration.parameters = head.names();
            declaration.constraints = constraints(layout.shapes, scopes, head);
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
            const value = declaredField(layout.shapes, scopes, new Written(form === null ? id : form.type, 0), i);
            declaration.names.push(
                distinct(
                    field.name.isEmpty() ? `f${i}` : fieldSpelling(field.name, layout.shapes.table.styleNames),
                    names,
                ),
            );
            declaration.fields.push(value);
            if (number === null && field.content.owned() && layout.releasing.has(field.type)) {
                declaration.ended.insert(i);
            }
        }
        if (number !== null) {
            if (identity(program, id)) {
                declaration.handle = native.named(definition);
            }
            const end = formEnd(layout, scopes, declaration, members[number]);
            used.pending = used.pending || (end !== null && end.stepped);
            declaration.end = move(end);
        }
        used.declaration(declaration);
        declarations.push(move(declaration));
    }
    return move(declarations);
}

// The applications of each generic declaration.
function applications(layout: Layout): Map<uint32, TypeId[]> {
    let result = new Map<uint32, TypeId[]>();
    for (const id of layout.structs) {
        const number = layout.shapes.table.generics.number(id);
        if (number === null) {
            continue;
        }
        if (!result.containsKey(number)) {
            let types: TypeId[] = [];
            result.set(number, move(types));
        }
        result[number].push(id);
    }
    return move(result);
}

export function formHome(program: Program, shapes: Shapes, type: TypeId): uint32 | null {
    const source = program.classLayout(type);
    if (source !== null) {
        return program.site(source.origin).module.position;
    }
    const home = shapes.selected.facts.names.home(type);
    return home === null ? null : home.position;
}
