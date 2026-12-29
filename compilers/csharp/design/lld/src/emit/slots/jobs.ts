import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import { Refusal } from "@program/targets/refusal";
import type { Selection } from "@program/targets/selection/selection";
import type { Alternatives } from "../../layout/view.js";
import type { Tree } from "../../tree/tree.js";

export function workerTargets(
    program: Program,
    selected: Selection,
    tree: Tree,
    choices: mut<Alternatives>,
): Refusal | null {
    design();
}
