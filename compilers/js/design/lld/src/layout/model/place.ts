/** [lld] Resolve global field layout. Operand evaluation is local to the body writer. */
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Field } from "@core/storage/layout";

/** [lld] Read the field by its closed owner and selected position. Never look it up by the source spelling. */
export function fieldAt(program: Program, owner: TypeId, position: uint32): Field {
    design();
}
