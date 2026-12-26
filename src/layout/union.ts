import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion);
}

export function armTag(program: Program, arm: TypeId): uint32 {
    return absence(program, arm) ? 0 : arm.position + 1;
}

export function includes(program: Program, type: TypeId, arm: TypeId): boolean {
    if (!tagged(program, type)) return type.same(arm);
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (program.types.member(type, i).same(arm)) return true;
    }
    return false;
}
