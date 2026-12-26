import { fieldAt, fieldRun, ownStruct } from "./class.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import { type Kind, kindInterface, kindCallable, kindShared, kindWeak, kindAtomic, kindGuard, kindMutex, kindMap, kindSet, kindEntry, kindIndex, kindPosition, kindUnion, kindString, kindArray, kindList, kindSlice, kindAbsence, kindError, kindVoid, kindBoolean, kindInt8, kindUInt8, kindInt16, kindUInt16, kindInt32, kindUInt32,
    kindInt64, kindUInt64, kindFloat16, kindBFloat16, kindFloat32, kindFloat64 } from "@types/domains/domains";
import { Type } from "../tree/type.js";

export function plainType(kind: Kind): Type | null {
    if (kind.same(kindInterface) || kind.same(kindCallable)) return new Type("Binding");
    if (kind.same(kindIndex) || kind.same(kindEntry)) return new Type("uint");
    if (kind.same(kindPosition)) return new Type("Position");
    if (kind.same(kindString)) return new Type("Text");
    if (kind.same(kindAbsence)) return new Type("byte");
    if (kind.same(kindError)) return new Type("Fault");
    if (kind.same(kindVoid)) return new Type("void");
    if (kind.same(kindBoolean)) return new Type("bool");
    if (kind.same(kindInt8)) return new Type("sbyte");
    if (kind.same(kindUInt8)) return new Type("byte");
    if (kind.same(kindInt16)) return new Type("short");
    if (kind.same(kindUInt16)) return new Type("ushort");
    if (kind.same(kindInt32)) return new Type("int");
    if (kind.same(kindUInt32)) return new Type("uint");
    if (kind.same(kindInt64)) return new Type("long");
    if (kind.same(kindUInt64)) return new Type("ulong");
    if (kind.same(kindFloat16)) return new Type("global::System.Half");
    if (kind.same(kindBFloat16)) return new Type("BFloat");
    if (kind.same(kindFloat32)) return new Type("float");
    if (kind.same(kindFloat64)) return new Type("double");
    return null;
}

export function blockKind(kind: Kind): boolean { return kind.same(kindArray) || kind.same(kindList); }

export function nativeBlock(kind: Kind): boolean { return kind.same(kindInterface) || kind.same(kindCallable) || handleName(kind) !== "" || kind.same(kindMap) || kind.same(kindSet) || kind.same(kindPosition) || kind.same(kindString) || blockKind(kind); }

// Storage copy and cleanup operate on owned fields only. A record with
// its own hook also needs a semantic action from the shared release plan.
export function dataRecord(program: Program, type: TypeId): Type | null {
    if (!ownStruct(program, type) || program.rows.shared(type)) return null;
    let result = new Type(`T${type.position}`);
    const fields = fieldRun(program, type);
    for (let i: uint32 = 0; i < fields.count; i += 1) {
        const field = fieldAt(program, type, i);
        const item = plainType(program.types.kind(field.type));
        if (!field.content.owned() || program.types.kind(field.type).same(kindSlice)) continue;
        if (item === null || item.keyword === "Binding" || item.keyword === "Fault" || item.keyword === "void") return null;
        if (item.storage()) result.retained = true;
    }
    return result;
}

// A closed record or object that needs a user release gets a named
// policy. Its representation is still the one used for ordinary calls.
function elementRecord(program: Program, type: TypeId): Type | null {
    if (program.types.kind(type).same(kindUnion)) {
        let variant = new Type(`T${type.position}`);
        variant.union = true;
        variant.retained = retainedVariant(program, type);
        if (program.rows.cleanup(type) !== null) variant.policy = type.position;
        return variant;
    }
    const data = dataRecord(program, type);
    if (data !== null) {
        const cleanup = program.rows.cleanup(type);
        if (cleanup === null || cleanup.hook === null) return data;
        let custom = data;
        custom.policy = type.position;
        return custom;
    }
    if (!ownStruct(program, type)) return null;
    let result = new Type(program.rows.shared(type) ? "Owner" : `T${type.position}`);
    result.indirect = program.rows.shared(type);
    result.policy = type.position;
    return result;
}

function policy(part: Type): string {
    const id = part.policy;
    if (id !== null && part.handle === "") return `M0.R${id}`;
    if (part.keyword === "Text") return "TextItems";
    if (part.storage()) return `StoredItems<${part.keyword}>`;
    return `PlainItems<${part.keyword}>`;
}

export function storage(program: Program, type: TypeId): boolean {
    if (program.rows.shared(type) || retainedVariant(program, type) || nativeBlock(program.types.kind(type))) return true;
    const record = dataRecord(program, type);
    return record !== null && record.retained;
}

export function sequenceType(program: Program, type: TypeId): Type | null {
    const kind = program.types.kind(type);
    if (!blockKind(kind) && !kind.same(kindSlice)) return null;
    const element = program.types.argument(type, 0);
    const item = program.types.kind(element);
    const part = blockKind(item) ? sequenceType(program, element) :
        plainType(item) ?? handleType(program, element) ?? elementRecord(program, element);
    if (part === null || part.handle === "Guard" || part.keyword === "Binding" || part.keyword === "Position" || part.keyword === "Fault" || part.keyword === "void") return null;
    if (part.block && part.policy !== null) return null;
    const view = kind.same(kindSlice);
    const text = part.keyword === "Text";
    let result = new Type(view ? `Slice<${part.keyword}>` : `ListBlock<${part.keyword}, ${policy(part)}>`);
    result.policy = part.handle === "" ? part.policy : null;
    result.textElement = text || part.textElement;
    result.elementHandle = part.handle === "" ? part.elementHandle : part.handle;
    result.retainedElement = part.storage();
    result.block = !view;
    result.view = view;
    result.smallElement = part.small() || part.smallElement;
    return result;
}

// Every arm uses the same representation here as it has in an ordinary slot.
export function armType(program: Program, arm: TypeId): Type {
    const plain = plainType(program.types.kind(arm));
    if (plain !== null) return plain;
    let result = handleType(program, arm) ?? sequenceType(program, arm) ?? tableType(program, arm) ??
        dataRecord(program, arm) ?? new Type(`T${arm.position}`);
    result.indirect = program.rows.shared(arm);
    return result;
}

export function movableOnly(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) return false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = armType(program, program.types.member(type, i));
        if (!arm.copyMethod()) return true;
    }
    return false;
}
export function retainedVariant(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) return false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (program.rows.shared(arm) || nativeBlock(program.types.kind(arm))) return true;
        const data = dataRecord(program, arm);
        if (data !== null && data.retained) return true;
    }
    return false;
}

function tableElement(program: Program, type: TypeId): Type | null {
    return plainType(program.types.kind(type)) ?? handleType(program, type) ?? elementRecord(program, type);
}

export function tableType(program: Program, type: TypeId): Type | null {
    const kind = program.types.kind(type);
    if (!kind.same(kindMap) && !kind.same(kindSet)) return null;
    const key = plainType(program.types.kind(program.types.argument(type, 0)));
    const value = kind.same(kindSet) ? new Type("byte") : tableElement(program, program.types.argument(type, 1));
    if (key === null || value === null || value.handle === "Guard" || value.keyword === "Binding" || value.keyword === "Position" || value.keyword === "Fault" || value.keyword === "void") return null;
    const text = key.keyword === "Text";
    const keys = text ? "TextKey" : `ScalarKey<${key.keyword}>`;
    const items = policy(value);
    let result = new Type(`MapBlock<${key.keyword}, ${value.keyword}, ${keys}, ${items}>`);
    result.policy = value.handle === "" ? value.policy : null;
    result.elementHandle = value.handle;
    result.retainedElement = value.storage();
    result.textElement = value.keyword === "Text" || value.textElement;
    result.table = true;
    result.textKey = text;
    result.smallElement = value.small() || value.smallElement;
    return result;
}

function handleName(kind: Kind): string {
    if (kind.same(kindShared)) return "Shared";
    if (kind.same(kindWeak)) return "Weak";
    if (kind.same(kindAtomic)) return "Atomic";
    if (kind.same(kindMutex)) return "Mutex";
    if (kind.same(kindGuard)) return "Guard";
    return "";
}

export function handleType(program: Program, type: TypeId): Type | null {
    const kind = program.types.kind(type);
    const name = handleName(kind);
    if (name === "") return null;
    const inner = program.types.argument(type, 0);
    const part = plainType(program.types.kind(inner)) ?? elementRecord(program, inner);
    if (part === null || part.keyword === "Binding" || part.keyword === "Position" || part.keyword === "Fault" || part.keyword === "void") return null;
    const text = part.keyword === "Text";
    const items = policy(part);
    const argument = kind.same(kindAtomic) || kind.same(kindGuard) ? part.keyword : `${part.keyword}, ${items}`;
    let result = new Type(`${name}<${argument}>`);
    result.handle = name;
    result.policy = part.policy;
    result.retainedElement = part.storage();
    result.smallElement = part.small();
    result.textElement = text || part.textElement;
    return result;
}
