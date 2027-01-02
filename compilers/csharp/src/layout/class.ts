import { runeName } from "../tree/type.js";
import { assemblyInstance } from "./platform.js";
import {
    kindInt16,
    kindUInt16,
    kindFloat16,
    kindBFloat16,
    kindStaticValue,
    kindBoolean,
    kindFloat64,
    kindInt64,
    kindUInt64,
    kindInt128,
    kindUInt128,
    kindFloat32,
    kindInt32,
    kindUInt32,
    kindChar,
    kindInt8,
    kindUInt8,
    kindNominal,
    kindRecord,
    kindUnion,
    type Kind,
} from "@types/domains/domains";
import type { ClassLayout, Field } from "@core/storage/layout";
import type { Run, ProgramPool } from "@core/storage/run";
import type { Program } from "@program/rows/program";
import { type TypeId, Application, ClassType, InterfaceType, LibraryType, RecordType } from "@types/rows/type-rows";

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

export function platformOwner(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.device || row.form.reference) {
        return false;
    }
    const category = row.form.category;
    return category !== null && category.called("owner") && !program.copies(type);
}

export function clrHandle(program: Program, id: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null || row.form.external === null || !nativeHandle(program, id)) {
        return false;
    }
    return (
        program.types.argumentCount(id) === 0 ||
        program.module(program.site(row.origin).module).packageInstance === assemblyInstance
    );
}

export function nativeHandle(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.device || row.form.reference || row.fields.count !== 0) {
        return false;
    }
    const category = row.form.category;
    return category !== null && category.called("handle") && program.copies(type);
}

// Source handles store their closed arguments without owning them on each copy.
// Runtime primitives such as pointers keep their own layout.
export function storedSlot(program: Program, type: TypeId, index: uint32): boolean {
    const storage = program.types.hiddenArgument(type, index);
    return storage !== null && storage.present() && !storage.pending();
}

export function storedHandle(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.runtime !== null || !nativeHandle(program, type) || clrHandle(program, type)) {
        return false;
    }
    for (let i: uint32 = 0; i < program.types.argumentCount(type); i += 1) {
        if (storedSlot(program, type, i)) {
            return true;
        }
    }
    return false;
}

// Native value declarations with a type argument and a static width
// use the supplier's generic struct over exact inline storage.
export function inlineCount(program: Program, type: TypeId): uint32 | null {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.reference || row.fields.count !== 0 || !program.copies(type)) {
        return null;
    }
    const category = row.form.category;
    if (category === null || !category.called("value") || program.types.argumentCount(type) !== 2) {
        return null;
    }
    return inlineWidth(program, type);
}

// The width as this type writes it. Null where a parameter stands for it.
export function inlineWidth(program: Program, type: TypeId): uint32 | null {
    const width = program.types.argument(type, 1);
    if (!program.types.kind(width).same(kindStaticValue)) {
        return null;
    }
    const value = program.types.staticValue(width);
    return !is<string>(value) && value.kind.same(kindUInt32) ? value.bits.word3 : null;
}

// A provider value with no public shape is still the complete CLR
// value, including its private state. Fixed-width providers have their own ABI.
export function opaqueValue(program: Program, type: TypeId): boolean {
    const row: borrow<ClassLayout | null> = program.classLayout(type);
    if (row === null || row.form.external === null || row.form.device || row.form.reference || row.fields.count !== 0) {
        return false;
    }
    const category = row.form.category;
    return category !== null && category.called("value") && program.copies(type) && inlineCount(program, type) === null;
}

export function ownStruct(program: Program, type: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    if (layout === null) {
        return program.recordLayout(type) !== null;
    }
    const category = layout.form.category;
    if (
        category !== null &&
        category.called("value") &&
        layout.fields.count !== 0 &&
        inlineCount(program, type) === null
    ) {
        return true;
    }
    return layout.form.external === null && layout.form.category === null && !layout.form.device;
}

// The same for the declaration of a class: no shared object, and no type of another assembly.
export function openStruct(program: Program, type: TypeId): boolean {
    const form = program.classForm(type);
    return form !== null && !form.reference && form.external === null && form.category === null && !form.device;
}

// `T | null`, a class, a record or a union, which C# writes as a struct with the same parameters.
export function inlineValue(program: Program, type: TypeId): boolean {
    const kind = program.types.kind(type);
    return kind.same(kindUnion) || kind.same(kindRecord) || kind.same(kindNominal);
}

export function identity(program: Program, type: TypeId): boolean {
    const layout: borrow<ClassLayout | null> = program.classLayout(type);
    return layout !== null && layout.form.reference;
}

export function scalarName(kind: Kind): string | null {
    if (kind.same(kindBoolean)) {
        return "bool";
    }
    if (kind.same(kindInt8)) {
        return "sbyte";
    }
    if (kind.same(kindUInt8)) {
        return "byte";
    }
    if (kind.same(kindInt16)) {
        return "short";
    }
    if (kind.same(kindUInt16)) {
        return "ushort";
    }
    if (kind.same(kindInt32)) {
        return "int";
    }
    if (kind.same(kindUInt32)) {
        return "uint";
    }
    if (kind.same(kindChar)) {
        return runeName;
    }
    if (kind.same(kindInt64)) {
        return "long";
    }
    if (kind.same(kindUInt64)) {
        return "ulong";
    }
    if (kind.same(kindInt128)) {
        return "global::System.Int128";
    }
    if (kind.same(kindUInt128)) {
        return "global::System.UInt128";
    }
    if (kind.same(kindFloat16)) {
        return "global::System.Half";
    }
    if (kind.same(kindBFloat16)) {
        return "global::Tsonic.Runtime.BFloat";
    }
    if (kind.same(kindFloat32)) {
        return "float";
    }
    if (kind.same(kindFloat64)) {
        return "double";
    }
    return null;
}

export function scalarWidth(kind: Kind): uint32 {
    if (kind.same(kindInt128) || kind.same(kindUInt128)) {
        return 16;
    }
    if (kind.same(kindBoolean) || kind.same(kindInt8) || kind.same(kindUInt8)) {
        return 1;
    }
    if (kind.same(kindInt32) || kind.same(kindUInt32) || kind.same(kindChar) || kind.same(kindFloat32)) {
        return 4;
    }
    if (kind.same(kindInt64) || kind.same(kindUInt64) || kind.same(kindFloat64)) {
        return 8;
    }
    return 2;
}

// Whether the type is a declaration with its arguments.
export function applied(program: Program, type: TypeId): boolean {
    return is<ClassType | InterfaceType | LibraryType | Application | RecordType>(program.types.at(type).shape);
}
