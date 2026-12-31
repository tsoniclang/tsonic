import type { ShapeTable } from "../layout/size.js";
import { design } from "../../design.js";
import type { Program } from "@program/rows/program";
import type { Selection } from "@program/targets/control/select";
import type { Tree } from "../tree/tree.js";

/** [lld] Refine shared Definitions once by CLR representation. Use the selected binder origins for declaration slots and calls. Map every member to its final representative before name allocation. Preserve concrete singleton storage and all selected checks. */
export function specialize(program: Program, selected: Selection, table: ShapeTable, tree: mut<Tree>): void {
    design();
}
