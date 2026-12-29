import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Layout } from "../layout/layout.js";
import type { Struct } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { CSharpOptions } from "./options.js";

export function applyAttributes(
    program: Program,
    options: CSharpOptions,
    layout: Layout,
    tree: mut<Tree>,
    types: mut<Struct[]>,
): Refusal | null {
    design();
}
