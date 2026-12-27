import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run } from "@core/storage/run";
import { type borrow, Error, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { kindRecord } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import { tagged } from "./union.js";

// The fields of a class or a record, in the order of the struct.
export function fieldRun(program: Program, type: TypeId): Run<Field> {
    const fields = program.rows.fieldsOf(type);
    if (fields === null) throw new Error("A type without fields");
    return fields;
}

export function fieldAt(program: Program, type: TypeId, position: uint32): borrow<Field, program> {
    return program.rows.fields.at(program.rows.pool.at(fieldRun(program, type), position));
}

// Whether the output has a struct of its own for the type: a class of the program, a record, or a union with a tag.
export function ownStruct(program: Program, type: TypeId): boolean {
    if (program.types.kind(type).same(kindRecord) || tagged(program, type)) return true;
    const layout: borrow<ClassLayout | null> = program.rows.classLayout(type);
    return layout !== null && layout.form.external === null;
}

// The field that gives an object without fields an address of its own.
export const emptyField = "nothing";
