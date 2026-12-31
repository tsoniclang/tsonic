import { optionalPayload } from "@program/types/type-contents";
import { Cleanup } from "@core/storage/layout";
import type { Field, ClassLayout } from "@core/storage/layout";
import type { External } from "@program/rows/boundary";
import type { Program } from "@program/rows/program";
import { kindSequence, kindArray, kindError, kindAbsence, kindTask, kindList, kindSlice } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";
import type { PassingMode } from "@types/rows/type-rows";
import { clrHandle, opaqueValue, ownStruct, fieldAt, nativeHandle, platformOwner } from "../layout/class.js";
import { identifier, qualified } from "../layout/platform.js";
import { armType, managedType, plainType, foreignType, structOwner } from "../layout/shape.js";
import type { Layout } from "../layout/layout.js";
import { tagged, armTag } from "../layout/union.js";
import { Type } from "../tree/type.js";
import { Transport } from "../tree/binding.js";

export function transport(program: Program, id: TypeId): Type | null {
    const kind = program.types.kind(id);
    if (kind.same(kindAbsence)) {
        return null;
    }
    const type = plainType(kind);
    if (type === null || kind.same(kindError) || type.keyword === "global::Tsonic.Runtime.BFloat") {
        return null;
    }
    return type.storage() && type.keyword !== "global::Tsonic.Runtime.Text" ? null : type;
}

// The verifier has already proved the lifetime and effect of every
// origin. Require a published source before erasing the read to its bits.
export function scalarLoan(program: Program, row: External): boolean {
    const sig = row.signature;
    if (!sig.content.read()) {
        return false;
    }
    const scalar = transport(program, sig.result);
    if (scalar === null || !scalar.scalar) {
        return false;
    }
    const origins = program.types.binding(sig.origins);
    const offset: uint32 = sig.receiver ? 1 : 0;
    for (let i: uint32 = 0; i < origins.count(); i += 1) {
        const input = origins.at(i).parameter;
        if (input === null ? !sig.receiver : input + offset >= sig.inputs.count) {
            return false;
        }
    }
    return origins.count() !== 0;
}

export function errorInput(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (access.mutable() || !program.types.kind(id).same(kindError)) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    let error = new Transport(type, type, 0, "System.Exception");
    error.conversion = "Exception";
    if (access.read()) {
        error.mode = "in ";
    }
    return error;
}

export function displayScalar(name: string): string {
    return scalarToken(name, true);
}

export function metadata(type: Type): string {
    return scalarToken(type.keyword, false);
}

function scalarToken(name: string, display: boolean): string {
    const names: string[] = [
        "void",
        "bool",
        "sbyte",
        "byte",
        "short",
        "ushort",
        "int",
        "uint",
        "long",
        "ulong",
        "global::System.Int128",
        "global::System.UInt128",
        "global::System.Half",
        "float",
        "double",
        "global::Tsonic.Runtime.Text",
    ];
    const clr: string[] = [
        "Void",
        "Boolean",
        "SByte",
        "Byte",
        "Int16",
        "UInt16",
        "Int32",
        "UInt32",
        "Int64",
        "UInt64",
        "Int128",
        "UInt128",
        "Half",
        "Single",
        "Double",
        "String",
    ];
    for (let i: uint32 = 0; i < names.len(); i += 1) {
        if (display && name === "System." + clr[i]) {
            return clr[i] === "String" ? "string" : names[i].replaceAll("global::", "");
        }
        if (!display && names[i] === name) {
            return "System." + clr[i];
        }
    }
    if (display) {
        return name;
    }
    throw new Error("Unclassified native type");
}

function ownerName(program: Program, layout: Layout, id: TypeId): string | null {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (row === null || !identifier(row.name)) {
        return null;
    }
    const key = row.form.external;
    const declared = key === null ? null : layout.shapes.declarations.get(key);
    if (declared !== null && program.types.argumentCount(id) === 0) {
        const spelling = qualified(declared);
        return spelling === null ? null : "global::" + spelling;
    }
    const owner = layout.shapes.owners.get(program.site(row.origin).module.position);
    if (owner === null) {
        return null;
    }
    const name = `${owner}.@${row.name}`;
    let types: string[] = [];
    for (let i: uint32 = 0; i < program.types.argumentCount(id); i += 1) {
        const item = armType(layout.shapes, program.types.argument(id, i));
        if (item.storage() || item.view || item.keyword === "void") {
            return null;
        }
        types.push(item.keyword);
    }
    return types.len() === 0 ? name : `${name}<${types.join(", ")}>`;
}

function array(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (access.mutable()) {
        return null;
    }
    const inner = program.types.argument(id, 0);
    if (program.types.kind(id).same(kindList) && clrHandle(program, inner)) {
        const owner = ownerName(program, layout, inner);
        const list = layout.select(program, id);
        if (owner === null || list === null) {
            return null;
        }
        let handles = new Transport(list, managedType(), 0, owner + "[]");
        handles.conversion = "ManagedArrays";
        handles.spelling = owner;
        if (access.read()) {
            handles.mode = "in ";
        }
        return handles;
    }
    const opaque = opaqueValue(program, inner);
    const part = opaque ? layout.select(program, inner) : transport(program, inner);
    if (part === null || part.keyword === "void") {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    let value = new Transport(type, part, 0, (opaque ? part.keyword : metadata(part)) + "[]");
    value.conversion = part.keyword === "global::Tsonic.Runtime.Text" ? "TextArrays" : "Arrays";
    if (access.read()) {
        value.mode = "in ";
    }
    return value;
}

function optional(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (access.mutable()) {
        return null;
    }
    const actual = optionalPayload(program, id);
    if (actual === null) {
        return null;
    }
    if (program.types.kind(actual).same(kindList) || (program.types.kind(actual).same(kindArray) && access.owned())) {
        const list = array(program, layout, actual, access);
        const union = layout.select(program, id);
        if (list === null || list.conversion === "ManagedArrays" || union === null) {
            return null;
        }
        let part = new Transport(
            access.read() ? new Type("global::Tsonic.Runtime.UnionLoan") : union,
            list.type,
            armTag(program, actual),
            list.native,
        );
        part.conversion = list.conversion;
        if (program.types.kind(actual).same(kindArray)) {
            const count = program.types.size(program.types.extent(actual));
            if (count === null || list.conversion !== "Arrays") {
                return null;
            }
            part.extent = count;
        }
        return part;
    }
    if (platformOwner(program, actual) || clrHandle(program, actual)) {
        if (access.read() && structOwner(layout.shapes, actual)) {
            return null;
        }
        const owner = ownerName(program, layout, actual);
        const type = layout.select(program, id);
        if (owner === null || type === null) {
            return null;
        }
        return new Transport(
            access.read() ? new Type("global::Tsonic.Runtime.UnionLoan") : type,
            clrHandle(program, actual) ? managedType() : foreignType(layout.shapes, actual),
            armTag(program, actual),
            owner,
        );
    }
    const plain = transport(program, actual);
    if (
        plain === null &&
        ((!opaqueValue(program, actual) && !ownStruct(program, actual)) || is<Cleanup>(program.cleanup(actual)))
    ) {
        return null;
    }
    const scalar = plain ?? layout.select(program, actual);
    if (scalar === null || scalar.keyword === "void" || (plain === null && scalar.storage())) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    const name =
        scalar.keyword === "global::Tsonic.Runtime.Text"
            ? "System.String"
            : "System.Nullable\u00601<" + (plain === null ? scalar.keyword : metadata(scalar)) + ">";
    return new Transport(
        access.read() ? new Type("global::Tsonic.Runtime.UnionLoan") : type,
        scalar,
        armTag(program, actual),
        name,
    );
}

function span(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (access.owned()) {
        return null;
    }
    const inner = program.types.argument(id, 0);
    if (access.read() && program.types.kind(inner).same(kindList)) {
        const list = array(program, layout, inner, access);
        const view = layout.select(program, id);
        if (list === null || list.conversion !== "Arrays" || view === null) {
            return null;
        }
        let parts = new Transport(view, list.type, 0, "System.ReadOnlySpan\u00601<" + list.native + ">");
        parts.conversion = "Arrays";
        return parts;
    }
    const scalar = transport(program, program.types.argument(id, 0));
    if (
        scalar === null ||
        (scalar.keyword === "global::Tsonic.Runtime.Text" && access.mutable()) ||
        scalar.keyword === "void"
    ) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null) {
        return null;
    }
    if (scalar.keyword === "global::Tsonic.Runtime.Text") {
        let texts = new Transport(type, scalar, 0, "System.ReadOnlySpan\u00601<System.String>");
        texts.conversion = "TextArrays";
        return texts;
    }
    const name = access.mutable() ? "Span" : "ReadOnlySpan";
    let part = new Transport(type, scalar, 0, "System." + name + "\u00601<" + metadata(scalar) + ">");
    part.conversion = name;
    return part;
}

export function passage(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (program.types.kind(id).same(kindSequence) && access.owned()) {
        const scalar = transport(program, program.types.argument(id, 0));
        if (scalar === null || scalar.storage() || scalar.keyword === "void") {
            return null;
        }
        const type = layout.select(program, id);
        if (type === null) {
            return null;
        }
        let result = new Transport(
            type,
            scalar,
            0,
            `global::System.Collections.Generic.IEnumerator<${scalar.keyword}>`,
        );
        result.conversion = "Enumerator";
        return result;
    }
    if (program.types.kind(id).same(kindList)) {
        return array(program, layout, id, access);
    }
    if (clrHandle(program, id)) {
        const name = ownerName(program, layout, id);
        if (name === null) {
            return null;
        }
        let field = new Transport(managedType(), managedType(), 0, name);
        field.mode = access.read() ? "in " : access.mutable() ? "ref " : "";
        return field;
    }
    if (nativeHandle(program, id) || opaqueValue(program, id)) {
        const value = layout.select(program, id);
        if (value === null) {
            return null;
        }
        let field = new Transport(value, value, 0, value.keyword);
        field.mode = access.read() ? "in " : access.mutable() ? "ref " : "";
        if (access.mutable() && opaqueValue(program, id)) {
            field.conversion = "ref ";
        }
        return field;
    }
    if (platformOwner(program, id)) {
        const owner = ownerName(program, layout, id);
        if (owner === null) {
            return null;
        }
        const type = foreignType(layout.shapes, id);
        let value = new Transport(type, type, 0, owner);
        value.mode = access.read() ? "in " : access.mutable() ? "ref " : "";
        if (type.foreignValue && !access.owned()) {
            value.native = "&" + owner;
        }
        return value;
    }
    if (tagged(program, id)) {
        return optional(program, layout, id, access);
    }
    if (program.types.kind(id).same(kindSlice)) {
        return span(program, layout, id, access);
    }
    const type = transport(program, id);
    if (type === null || (access.mutable() && type.keyword === "global::Tsonic.Runtime.Text")) {
        return null;
    }
    let part = new Transport(type, type, 0, metadata(type));
    if (access.mutable()) {
        part.mode = "ref ";
        part.conversion = "ref ";
        part.native = "&" + part.native;
    } else if (access.read()) {
        part.mode = "in ";
    }
    return part;
}

export function outcome(program: Program, layout: mut<Layout>, id: TypeId, access: PassingMode): Transport | null {
    if (program.types.kind(id).same(kindArray)) {
        const result = array(program, layout, id, access);
        const count = program.types.size(program.types.extent(id));
        if (result === null || count === null) {
            return null;
        }
        let fixed = result;
        fixed.extent = count;
        return fixed;
    }
    if (program.types.kind(id).same(kindList) && platformOwner(program, program.types.argument(id, 0))) {
        const type = layout.select(program, id);
        const owner = ownerName(program, layout, program.types.argument(id, 0));
        if (type === null || owner === null || !access.owned()) {
            return null;
        }
        const item = foreignType(layout.shapes, program.types.argument(id, 0));
        let result = new Transport(type, item, 0, owner + "[]");
        result.conversion = "Owners";
        return result;
    }
    if (!program.types.kind(id).same(kindTask)) {
        return passage(program, layout, id, access);
    }
    const inner = program.types.argument(id, 0);
    if (program.types.kind(inner).same(kindTask)) {
        return null;
    }
    const data = outcome(program, layout, inner, access);
    const job = layout.select(program, id);
    if (
        data === null ||
        job === null ||
        data.type.view ||
        data.conversion === "Owners" ||
        data.conversion === "Enumerator"
    ) {
        return null;
    }
    const suffix = data.type.keyword === "void" ? "" : "\u00601<" + data.native + ">";
    let result = new Transport(job, data.type, data.armIndex, "System.Threading.Tasks.Task" + suffix);
    result.conversion = data.conversion;
    result.extent = data.extent;
    result.taskPart = data.scalar;
    return result;
}

// An exclusive loan of a class whose fields are all scalar uses a
// provider value passed by ref. No hook or ownership travels with it.
export function mutableFields(program: Program, layout: mut<Layout>, id: TypeId): Transport | null {
    const row: borrow<ClassLayout | null> = program.classLayout(id);
    if (
        row === null ||
        row.form.reference ||
        (row.form.category !== null && !row.form.category.called("value")) ||
        row.fields.count === 0
    ) {
        return null;
    }
    const owner = ownerName(program, layout, id);
    if (owner === null) {
        return null;
    }
    const type = layout.select(program, id);
    if (type === null || type.separate) {
        return null;
    }
    let fields: string[] = [];
    for (let i: uint32 = 0; i < row.fields.count; i += 1) {
        const field: Field = fieldAt(program, id, i);
        const part = transport(program, field.type);
        if (!identifier(field.name) || !field.content.owned() || field.frozen || part === null || part.storage()) {
            return null;
        }
        fields.push(field.restricted ? "" : field.name);
    }
    let slot = new Transport(type, type, 0, owner);
    slot.mode = "ref ";
    slot.spelling = fields.join(",");
    slot.conversion = "Fields";
    return slot;
}
