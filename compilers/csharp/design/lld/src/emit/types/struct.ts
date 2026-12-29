import type { Runtime } from "../../tree/catalog.js";
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import { Struct } from "../../tree/item.js";

export function emitTypes(program: Program, layout: Layout, used: mut<Runtime>): Struct[] {
    design();
}
