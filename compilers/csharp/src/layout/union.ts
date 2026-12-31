import type { TypeNames } from "@program/types/public-names";
import { Id } from "@base/identity/id";
import type { TypeRow } from "@types/rows/type-rows";
import { distinct, identifierKey } from "../tree/item.js";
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

export function armTag(program: Program, arm: TypeId): uint32 {
    return absence(program, arm) ? 0 : arm.position + 1;
}

export function optionalText(program: Program, type: TypeId): uint32 | null {
    const text = optionalPayload(program, type);
    return text !== null && program.types.kind(text).same(kindString) ? armTag(program, text) : null;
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

function initial(text: string, upper: boolean): string {
    for (const symbol of text) {
        const code = symbol.code;
        if (upper && code >= 97 && code <= 122) {
            return (fromCode(code - 32) ?? "") + text.slice(text.start().next() ?? text.end(), text.end());
        }
        if (!upper && code >= 65 && code <= 90) {
            return (fromCode(code + 32) ?? "") + text.slice(text.start().next() ?? text.end(), text.end());
        }
        break;
    }
    return text;
}

export function carrierName(program: Program, names: TypeNames, type: TypeId): string {
    let parts: string[] = [];
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        const arm = program.types.member(type, i);
        if (absence(program, arm)) {
            continue;
        }
        if (parts.len() === 3) {
            parts.push("More");
            break;
        }
        parts.push(initial(names.type(arm), true));
    }
    if (parts.len() === 0) {
        return "Absence";
    }
    return bounded(parts.len() === 1 ? "Optional" + parts[0] : parts.join("Or"));
}

export function payloadNames(program: Program, names: TypeNames, products: TypeId[]): Map<uint32, string> {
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
            const stem = valueName(bounded(initial(names.type(arm), false)));
            const name = distinct(identifierKey(stem), taken);
            fields.set(armTag(program, arm), valueName(name));
        }
    }
    return move(fields);
}
