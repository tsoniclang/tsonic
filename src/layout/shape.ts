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

export function storage(program: Program, type: TypeId): boolean {
    return program.rows.shared(type) || retainedVariant(program, type) || nativeBlock(program.types.kind(type));
}

export function sequenceType(program: Program, type: TypeId): Type | null {
    const kind = program.types.kind(type);
    if (!blockKind(kind) && !kind.same(kindSlice)) return null;
    const element = program.types.argument(type, 0);
    const item = program.types.kind(element);
    const part = blockKind(item) ? sequenceType(program, element) : plainType(item);
    if (part === null || part.keyword === "Binding" || part.keyword === "Position" || part.keyword === "Fault" || part.keyword === "void") return null;
    const view = kind.same(kindSlice);
    const text = part.keyword === "Text";
    const policy = part.block ? `NestedItems<${part.keyword}>` : text ? "TextItems" : `PlainItems<${part.keyword}>`;
    let result = new Type(view ? `Slice<${part.keyword}>` : `ListBlock<${part.keyword}, ${policy}>`);
    result.textElement = text || part.textElement;
    result.nestedElement = part.block;
    result.block = !view;
    result.view = view;
    result.smallElement = part.small() || part.smallElement;
    return result;
}

// Optional text and position values carry a native owner in the active arm.
export function retainedVariant(program: Program, type: TypeId): boolean {
    if (!program.types.kind(type).same(kindUnion)) return false;
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const kind = program.types.kind(program.types.member(type, i));
        if (kind.same(kindPosition) || kind.same(kindString) || handleName(kind) !== "") return true;
    }
    return false;
}

export function tableType(program: Program, type: TypeId): Type | null {
    const kind = program.types.kind(type);
    if (!kind.same(kindMap) && !kind.same(kindSet)) return null;
    const key = plainType(program.types.kind(program.types.argument(type, 0)));
    const value = kind.same(kindSet) ? new Type("byte") : plainType(program.types.kind(program.types.argument(type, 1)));
    if (key === null || value === null || value.keyword === "Binding" || value.keyword === "Position" || value.keyword === "Fault" || value.keyword === "void") return null;
    const text = key.keyword === "Text";
    const policy = text ? "TextKey" : `ScalarKey<${key.keyword}>`;
    const items = value.keyword === "Text" ? "TextItems" : `PlainItems<${value.keyword}>`;
    let result = new Type(`MapBlock<${key.keyword}, ${value.keyword}, ${policy}, ${items}>`);
    result.textElement = value.keyword === "Text";
    result.table = true;
    result.textKey = text;
    result.smallElement = value.small();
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
    const part = plainType(program.types.kind(program.types.argument(type, 0)));
    if (part === null || part.keyword === "Binding" || part.keyword === "Position" || part.keyword === "Fault" || part.keyword === "void") return null;
    const text = part.keyword === "Text";
    const policy = text ? "TextItems" : `PlainItems<${part.keyword}>`;
    const argument = kind.same(kindAtomic) || kind.same(kindGuard) ? part.keyword : `${part.keyword}, ${policy}`;
    let result = new Type(`${name}<${argument}>`);
    result.handle = name;
    result.smallElement = part.small();
    result.textElement = text;
    return result;
}
