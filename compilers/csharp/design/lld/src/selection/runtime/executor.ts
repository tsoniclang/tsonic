import { design } from "../../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { Publication } from "../../tree/publication.js";
import type { Tree } from "../../tree/tree.js";

/** [lld] Route the selected implicit executor through the reserved native members and public bridges. Callback invocation and release needs stay independent. */
export function executorInputs(
    program: Program,
    selected: Selection,
    type: string,
    tree: mut<Tree>,
    exports: mut<Publication[]>,
): void {
    design();
}
