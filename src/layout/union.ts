import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

// The single payload of an Option. Member order is immaterial.
export function onlyArm(program: Program, type: TypeId): TypeId | null {
    if (!program.types.kind(type).same(kindUnion) || program.types.memberCount(type) !== 2) return null;
    const first = program.types.member(type, 0);
    const second = program.types.member(type, 1);
    if (absence(program, first)) return second;
    return absence(program, second) ? first : null;
}
