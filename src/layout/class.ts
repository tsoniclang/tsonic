import type { Field } from "@core/storage/layout";
import type { Run } from "@core/storage/run";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function fieldRun(program: Program, type: TypeId): Run<Field> {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) throw new Error("A type without fields");
    return fields;
}

export function fieldAt(program: Program, type: TypeId, position: uint32): Field {
    return program.rows.fields.at(program.rows.pool.at(fieldRun(program, type), position));
}

export function ownStruct(program: Program, type: TypeId): boolean {
    const layout = program.rows.classLayout(type);
    if (layout === null) return program.rows.recordLayout(type) !== null;
    return layout.form.external === null && !layout.form.reference && !layout.form.device;
}
