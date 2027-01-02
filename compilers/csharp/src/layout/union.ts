import type { Definitions } from "@program/targets/definitions";
import type { TypeNames } from "@program/types/public-names";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { distinct, identifierKey, initial } from "../tree/item.js";
import { clrHandle, opaqueValue, scalarName, storedHandle } from "./class.js";
import { valueName } from "./platform.js";
import { optionalPayload } from "@program/types/type-contents";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion, kindString } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion);
}

// A union and the same union with null have one struct: the tag of null is always zero.
export function sameStruct(program: Program, first: TypeId, second: TypeId): boolean {
    return program.types.withoutAbsence(first).same(program.types.withoutAbsence(second));
}

// Whether null is an alternative. The union without it need not be a type of the program.
export function withAbsence(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) {
            return true;
        }
    }
    return false;
}

export function armTag(program: Program, arm: TypeId): uint32 {
    return absence(program, arm) ? 0 : arm.position + 1;
}

export function nullablePayload(program: Program, type: TypeId): TypeId | null {
    const part = optionalPayload(program, type);
    if (part === null) {
        return null;
    }
    const kind = program.types.kind(part);
    return kind.same(kindString) ||
        scalarName(kind) !== null ||
        clrHandle(program, part) ||
        storedHandle(program, part) ||
        opaqueValue(program, part)
        ? part
        : null;
}

function bounded(text: string): string {
    let name = "";
    let count: uint32 = 0;
    for (const symbol of text) {
        if (count === 96) {
            break;
        }
        name += fromCode(symbol.code) ?? "_";
        count += 1;
    }
    return name;
}

export function carrierName(definitions: Definitions, type: TypeId): string {
    return bounded(definitions.unionName(type));
}

export function payloadNames(
    program: Program,
    names: TypeNames,
    products: TypeId[],
    forms: Map<uint32, string>,
): Map<uint32, string> {
    let fields = new Map<uint32, string>();
    let taken = new Set<string>();
    let members = new Set<uint32>();
    for (const product of products) {
        if (!tagged(program, product)) {
            continue;
        }
        for (let i: uint32 = 0; i < program.types.memberCount(product); i += 1) {
            const arm = program.types.member(product, i);
            if (!absence(program, arm)) {
                members.insert(arm.position);
            }
        }
    }
    for (let i: uint32 = 0; i < program.types.count(); i += 1) {
        if (members.contains(i)) {
            const arm = new Id<TypeRow>(i);
            const stem = valueName(bounded(initial(forms.get(i) ?? names.type(arm), false)));
            const name = distinct(identifierKey(stem), taken);
            fields.set(armTag(program, arm), valueName(name));
        }
    }
    return move(fields);
}
