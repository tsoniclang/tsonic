import type { Runtime } from "../../tree/catalog.js";
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

/** [lld] Add each required bounded-stack release helper to Tree.unwind once. */
export function stepped(program: Program, layout: Layout, tree: mut<Tree>, consuming: Set<uint32>, used: mut<Runtime>): void {
    design();
}
