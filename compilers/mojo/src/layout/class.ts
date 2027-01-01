import { rolePointer } from "@source/facts";
import type { PackedField } from "@core/storage/packed";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run, ProgramPool } from "@core/storage/run";
import { type borrow, Error, type uint32 } from "@platform/core";
import { startsAt } from "@platform/strings";
import { concat } from "../platform/format.js";
import type { Program } from "@program/rows/program";
import { kindNominal, kindRecord } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { tagged } from "./union.js";

export function rawPointer(layout: ClassLayout | null): boolean {
    return layout !== null && rolePointer.same(layout.form.runtime);
}

// The values of an imported class compare as handles.
export function nativeHandle(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(id);
    return program.types.kind(id).same(kindNominal) && layout !== null && layout.form.external !== null;
}

// Two values of the class are the same only as objects.
export function identity(program: Program, id: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(id);
    return layout !== null && layout.form.reference;
}

// The fields of a class or a record, in the order of the struct.
export function fieldRun(program: Program, type: TypeId): Run<Field, ProgramPool> {
    const fields = program.fieldsOf(type);
    if (fields === null) {
        throw new Error("A type without fields");
    }
    return fields;
}

export function fieldAt(program: Program, type: TypeId, position: uint32): Field {
    return program.field(program.at(fieldRun(program, type), position));
}

// Whether the output has a struct of its own for the type: a class of the program, a record, or a union with a tag.
export function ownStruct(program: Program, type: TypeId): boolean {
    if (program.types.kind(type).same(kindRecord) || tagged(program, type)) {
        return true;
    }
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    return layout !== null && layout.form.external === null;
}

// Keep generated methods and their associated types distinct even when
// the source uses our escape prefix. A provider owns its native spellings.
export function fieldName(program: Program, type: TypeId, name: string): string {
    if (name !== "copy" && name !== "release" && !startsAt(name, 0, "__") && !startsAt(name, 0, "field_")) {
        return name;
    }
    return ownStruct(program, type) ? concat("field_", name) : name;
}

// §37. Even with a low cap the enclosing alignment and the whole
// displacement can still permit the ordinary typed field at this offset.
export function needsUnits(field: PackedField, outer: uint32): boolean {
    return outer < field.natural || field.offset.word3 % field.natural !== 0;
}

// Whether one struct stands for all applications of this class.
export function genericClass(program: Program, type: TypeId): boolean {
    return (
        program.types.kind(type).same(kindNominal) &&
        program.types.argumentCount(type) !== 0 &&
        ownStruct(program, type) &&
        program.packed(type) === null
    );
}
