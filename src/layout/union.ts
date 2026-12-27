import { optionalPayload } from "@program/types/type-contents";
import type { uint32 } from "@platform/core";
import { concat, decimal } from "../platform/format.js";
import type { Program } from "@program/rows/program";
import { kindAbsence, kindUnion } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindAbsence);
}

export function tagged(program: Program, type: TypeId): boolean {
    return program.types.kind(type).same(kindUnion) && optionalPayload(program, type) === null;
}

export function nullable(program: Program, type: TypeId): boolean {
    for (let i: uint32 = 0; i < program.types.memberCount(type); i += 1) {
        if (absence(program, program.types.member(type, i))) return true;
    }
    return false;
}

export function unionName(type: TypeId): string { return concat("Union_", decimal(type.position)); }
export function unionPath(type: TypeId): string { return concat("crate::tsonic_types::", unionName(type)); }

export function armName(type: TypeId): string { return concat("Arm", decimal(type.position)); }

export function armPath(type: TypeId, arm: TypeId): string {
    return concat(concat(unionPath(type), "::"), armName(arm));
}

export function loanName(type: TypeId): string { return concat(unionName(type), "_Loan"); }
export function loanPath(type: TypeId): string { return concat("crate::tsonic_types::", loanName(type)); }
export function loanArm(type: TypeId, arm: TypeId): string {
    return concat(concat(loanPath(type), "::"), armName(arm));
}
