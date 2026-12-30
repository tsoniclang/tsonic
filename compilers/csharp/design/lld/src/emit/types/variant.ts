import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

/** [lld] Admit a pattern only for disjoint unrestricted payloads with no CLR backing or byref. */
export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    design();
}
