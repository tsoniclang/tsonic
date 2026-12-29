import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import { type Struct } from "../tree/item.js";

export function packedTypes(program: Program, layout: Layout, types: mut<Struct[]>): Refusal | null {
    design();
}
