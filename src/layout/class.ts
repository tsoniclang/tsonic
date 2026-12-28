import type { ClassLayout } from "@core/storage/layout";
import { type borrow, type ImplicitlyCopyable, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

export function structName(id: TypeId): string { return concat("T", decimal(id.position)); }
export function structPath(id: TypeId): string { return concat("crate::tsonic_types::", structName(id)); }

export function nativeOwner(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && row.form.external !== null && !program.copies(id);
}

export function identity(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(id);
    return layout !== null && layout.form.reference;
}

export class FieldName implements ImplicitlyCopyable {
    readonly owner: string;
    readonly source: string;
    readonly native: string;
    readonly storage: string;
    constructor(owner: string, source: string, native: string, storage: string) {
        this.storage = storage;
        this.owner = owner;
        this.source = source;
        this.native = native;
    }
}

export function localField(position: uint32): string { return concat("field", decimal(position)); }

export function pointerClass(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    return row !== null && (row.form.runtime ?? "") === "pointer.Pointer";
}

export function nativeField(program: Program, names: List<FieldName>, type: TypeId, position: uint32): FieldName | null {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null || layout.form.external === null) return null;
    const field = program.field(program.at(layout.fields, position));
    for (let i: uint32 = 0; i < rowCount(names); i += 1) {
        const name = rowAt(names, i);
        if (name.owner === layout.form.external && name.source === field.name) return name;
    }
    return null;
}

export function fieldName(program: Program, names: List<FieldName>, type: TypeId, position: uint32): string {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null) return localField(position);
    if (layout.form.external === null) {
        if (position === 2 && rowCount(names) !== 0) {
            const first = rowAt(names, 0);
            if (first.source === "offered" && first.owner === structPath(type)) return first.native;
        }
        return localField(position);
    }
    const native = nativeField(program, names, type, position);
    return concat("r#", native === null ? program.field(program.at(layout.fields, position)).name : native.native);
}
