import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { Refusal } from "@program/targets/refusal";
import type { Layout } from "../../layout/layout.js";
import { type Tree } from "../../tree/tree.js";

export function selectFrame(
    program: Program,
    selected: Selection,
    layout: mut<Layout>,
    tree: mut<Tree>,
    executor: string,
): Refusal | null {
    design();
}
