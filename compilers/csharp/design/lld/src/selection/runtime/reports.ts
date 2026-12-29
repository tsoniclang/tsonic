import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Adapter } from "../../tree/binding.js";

export function failureTags(program: Program, kind: TypeId, code: TypeId, row: mut<Adapter>): boolean {
    design();
}
