import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

export function variant(program: Program, layout: Layout, type: TypeId): Struct {
    design();
}
