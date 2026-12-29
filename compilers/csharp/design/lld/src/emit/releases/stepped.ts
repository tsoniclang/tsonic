import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

export function stepped(program: Program, layout: Layout, tree: mut<Tree>, consuming: Set<uint32>): void {
    design();
}
