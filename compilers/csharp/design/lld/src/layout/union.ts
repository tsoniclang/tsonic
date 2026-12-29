import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";

export function absence(program: Program, type: TypeId): boolean {
    design();
}

export function tagged(program: Program, type: TypeId): boolean {
    design();
}

export function armTag(program: Program, arm: TypeId): uint32 {
    design();
}

export function optionalText(program: Program, type: TypeId): uint32 | null {
    design();
}
