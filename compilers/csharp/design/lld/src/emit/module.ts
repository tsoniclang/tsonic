import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import type { Layout } from "../layout/layout.js";
import { Tree } from "../tree/tree.js";

export function reserveModule(program: Program, selected: Selection, layout: mut<Layout>): Tree | Refusal {
    design();
}

export function emitModule(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
): Refusal | null {
    design();
}

export function selectMembers(selected: Selection, tree: mut<Tree>, main: uint32 | null): void {
    design();
}
