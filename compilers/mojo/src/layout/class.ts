import { rolePointer } from "@source/facts";
import type { PackedField } from "@core/storage/packed";
import type { ClassForm } from "@core/storage/layout";
import type { uint32 } from "@platform/core";
import { startsAt } from "@platform/strings";
import { concat } from "../platform/format.js";
import type { Program } from "@program/rows/program";
import { kindNominal, kindRecord } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { tagged } from "./union.js";

export function rawPointer(program: Program, type: TypeId): boolean {
    const form = nominal(program, type);
    return form !== null && rolePointer.same(form.runtime);
}

function nominal(program: Program, type: TypeId): ClassForm | null {
    return program.types.kind(type).same(kindNominal) ? program.classForm(type) : null;
}

// The values of an imported class compare as handles.
export function nativeHandle(program: Program, id: TypeId): boolean {
    const form = nominal(program, id);
    return form !== null && form.external !== null;
}

// Two values of the class are the same only as objects.
export function identity(program: Program, id: TypeId): boolean {
    const form = nominal(program, id);
    return form !== null && form.reference;
}

// Whether the output has a struct of its own for the type: a class of the program, a record, or a union with a tag.
export function ownStruct(program: Program, type: TypeId): boolean {
    if (program.types.kind(type).same(kindRecord) || tagged(program, type)) {
        return true;
    }
    const form = nominal(program, type);
    return form !== null && form.external === null;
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
