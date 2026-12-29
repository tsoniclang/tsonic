import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";

import type { Tree } from "../../tree/tree.js";

/** [lld] Check the recorded native field requirements while selecting the attribute's CLR target. */
export function needsAddress(tree: Tree, type: TypeId, field: uint32): boolean {
    design();
}
