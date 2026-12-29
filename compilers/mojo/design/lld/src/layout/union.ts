import { design } from "../../design.js";
import type { uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type Kind } from "@types/domains/domains";
import type { TypeId } from "@types/rows/type-rows";

export function scalar(kind: Kind): boolean {
    design();
}

export function dispatched(kind: Kind): boolean {
    design();
}

export function absence(program: Program, type: TypeId): boolean {
    design();
}

export function onlyArm(program: Program, type: TypeId): TypeId | null {
    design();
}

export function tagged(program: Program, type: TypeId): boolean {
    design();
}

export function armTag(program: Program, arm: TypeId): uint32 {
    design();
}

export function scalarUnion(program: Program, type: TypeId): boolean {
    design();
}

export function wrappedArm(program: Program, union: TypeId, arm: TypeId): boolean {
    design();
}
