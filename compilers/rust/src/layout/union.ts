import { optionalPayload } from "@program/types/type-contents";
import type { uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Program } from "@program/rows/program";
import type { TypeNames } from "@program/types/public-names";
import { kindAbsence, kindUnion, labelOf } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null;
}

export function nullable(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) {
            return true;
        }
    }
    return false;
}

// A union and the same union with null have one enum.
export function unionName(program: Program, type: TypeId): string {
    return concat("Union_", decimal(program.types.withoutAbsence(type).position));
}
export function unionPath(program: Program, type: TypeId): string {
    return concat("crate::tsonic_types::", unionName(program, type));
}

export function partName(program: Program, names: TypeNames, type: TypeId): string {
    return concat(labelOf(program.types.kind(type)), concat("_", names.code(type)));
}

export function loanName(program: Program, type: TypeId): string {
    return concat(unionName(program, type), "_Loan");
}
export function loanPath(program: Program, type: TypeId): string {
    return concat("crate::tsonic_types::", loanName(program, type));
}
