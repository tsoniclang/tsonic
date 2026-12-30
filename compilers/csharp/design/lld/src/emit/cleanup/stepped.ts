import type { Runtime } from "../../tree/catalog.js";
import type { Routine } from "../../tree/routine.js";
import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Layout } from "../../layout/layout.js";
import type { Tree } from "../../tree/tree.js";

/** [lld] Add each required bounded-stack release helper to Tree.unwind once. */
export function stepped(program: Program, layout: Layout, tree: mut<Tree>, used: mut<Runtime>): void {
    design();
}

/** [lld] Prepare a captured environment's end and its release dependencies when creating this closure. */
export function environmentEnd(layout: mut<Layout>, method: uint32, consuming: boolean): Routine | null {
    design();
}
