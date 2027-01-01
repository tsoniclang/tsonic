import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { type TypeId } from "@types/rows/type-rows";

export function ownCycle(program: Program, definitions: Definitions, type: TypeId): boolean {
    design();
}
