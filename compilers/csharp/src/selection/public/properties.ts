import type { TypeId } from "@types/rows/type-rows";

import type { Tree } from "../../tree/tree.js";

export function needsAddress(tree: Tree, type: TypeId, field: uint32): boolean {
    for (const row of tree.methods) {
        if (row.required.needsAddress(type.position, field)) {
            return true;
        }
    }
    return false;
}
