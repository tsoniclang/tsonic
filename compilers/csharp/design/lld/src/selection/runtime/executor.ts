import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/selection/selection";
import type { Publication } from "../../tree/publication.js";
import type { Tree } from "../../tree/tree.js";

export function executorInputs(
    program: Program,
    selected: Selection,
    type: string,
    tree: mut<Tree>,
    exports: mut<Publication[]>,
): void {
    design();
}
