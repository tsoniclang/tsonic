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
