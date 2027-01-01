import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";

import type { Layout } from "../../layout/layout.js";

/** [lld] Include the native field requirements and the address used to release a physically owned child when selecting any CLR property, implicit or requested. */
export function needsAddress(layout: Layout, type: TypeId, field: uint32): boolean {
    design();
}
