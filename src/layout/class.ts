import { kindStaticValue, kindUInt32 } from "@types/domains/domains";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run } from "@core/storage/run";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function fieldRun(program: Program, type: TypeId): Run<Field> {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) throw new Error("A type without fields");
    return fields;
}

export function fieldAt(program: Program, type: TypeId, position: uint32): borrow<Field, program> {
    return program.rows.fields.at(program.rows.pool.at(fieldRun(program, type), position));
}

export function platformOwner(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
    if (row === null || row.form.device || row.form.reference) return false;
    const category = row.form.category;
    return category !== null && category.called("owner") && !program.copies(type);
}

export function nativeHandle(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
    if (row === null || row.form.device || row.form.reference || row.fields.count !== 0) return false;
    const category = row.form.category;
    return category !== null && category.called("handle") && program.copies(type);
}

// Native value declarations with a type argument and a static width
// use the supplier's generic struct over exact inline storage.
export function inlineCount(program: Program, type: TypeId): uint32 | null {
    const row: borrow<ClassLayout | null> = program.rows.classLayout(type);
    if (row === null || row.form.reference || row.fields.count !== 0 || !program.copies(type)) return null;
    const category = row.form.category;
    if (category === null || !category.called("value") || program.types.argumentCount(type) !== 2) return null;
    const width = program.types.argument(type, 1);
    if (!program.types.kind(width).same(kindStaticValue)) return null;
    const value = program.types.staticValue(width);
    return value.kind.same(kindUInt32) ? value.bits.low : null;
}

export function ownStruct(program: Program, type: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
    if (layout === null) return program.rows.recordLayout(type) !== null;
    const category = layout.form.category;
    if (category !== null && category.called("value") && layout.fields.count !== 0 && inlineCount(program, type) === null) return true;
    return layout.form.external === null && layout.form.category === null && !layout.form.device;
}
