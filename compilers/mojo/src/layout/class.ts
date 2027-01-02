import type { Types } from "@types/formation/formation";
import { BindingRef } from "@core/bodies/structure";
import { ArmPath, type Component, Deref, FieldPath, type Location, SavedIndex } from "@program/targets/control/events";
import type { SelectedBody } from "@program/targets/control/bodies";
import { rowAt, rowCount } from "@platform/list";
import type { Definitions } from "@program/targets/definitions";
import { rolePointer } from "@source/facts";
import type { PackedField } from "@core/storage/packed";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run, ProgramPool } from "@core/storage/run";
import { type borrow, is, Error, type uint32 } from "@platform/core";
import { startsAt } from "@platform/strings";
import { concat } from "../platform/format.js";
import type { Program } from "@program/rows/program";
import { kindNominal, kindRecord } from "@types/domains/domains";
import { type TypeId, Variable } from "@types/rows/type-rows";
import { tagged, onlyArm } from "./union.js";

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

// The type of a field as its declaration or the open record writes it.
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId | null {
    const field = program.field(program.at(fieldRun(program, type), position));
    if (field.declared !== null) {
        return field.declared;
    }
    const family = source.record(type);
    return family === null ? null : program.types.argument(family.pattern, position);
}

// The type of a place as the declarations write it, or null if no parameter is in it.
export function declaredPlace(
    program: Program,
    source: Definitions,
    body: SelectedBody,
    value: Location,
): TypeId | null {
    const root = value.root;
    if (!is<BindingRef>(root)) {
        return null;
    }
    let closed = body.binding(root).type;
    let type = body.binding(root).declared;
    for (let i: uint32 = 0; i < rowCount(value.path) && type !== null; i += 1) {
        const step: borrow<Component> = rowAt(value.path, i);
        if (!program.types.at(type).open) {
            return null;
        }
        if (is<Variable>(program.types.at(type).shape)) {
            return type;
        }
        if (is<FieldPath>(step)) {
            type = openMember(program, source, closed, type, step);
            closed = step.type;
        } else if (is<ArmPath>(step)) {
            const arm = onlyArm(program, type);
            type = arm ?? source.arm(type, closed, step.type);
            closed = step.type;
        } else if (is<SavedIndex>(step)) {
            type = program.types.argument(type, 0);
            closed = step.type;
        } else if (is<Deref>(step)) {
            closed = step.type;
        } else {
            throw new Error("Expected a place with one declaration");
        }
    }
    return type;
}

// The field of an open record is its argument. The field of a class has the parameters of the class.
function openMember(
    program: Program,
    source: Definitions,
    closed: TypeId,
    owner: TypeId,
    step: FieldPath,
): TypeId | null {
    const types: borrow<Types> = program.types;
    if (types.kind(owner).same(kindRecord)) {
        return types.argument(owner, step.index);
    }
    const declared = openField(program, source, closed, step.index);
    if (declared === null || !types.at(declared).open) {
        return null;
    }
    const shape = types.at(declared).shape;
    if (is<Variable>(shape)) {
        return types.argument(owner, shape.position);
    }
    for (let i: uint32 = 0; i < types.argumentCount(owner); i += 1) {
        const argument = types.at(types.argument(owner, i)).shape;
        if (!is<Variable>(argument) || argument.position !== i) {
            throw new Error("The end of a field of another class needs its own function");
        }
    }
    return declared;
}
