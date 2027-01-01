import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

/** [lld] Admit a pattern only for disjoint unrestricted payloads with no CLR backing or byref. */
/** [lld] Record the layout's chosen payload names in tag order, excluding absence. */
/** [lld] Mark source interface arms and all occurrences of a repeated CLR field type for a named factory. No choice of conversion may depend on field iteration order. */
export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    design();
}
