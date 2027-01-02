import { design } from "../../design.js";
import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Adapter } from "../../tree/binding.js";

/** [lld] Validate the optional kind as uint32 and retain only the integer and text tags of the code sum. */
export function failureTags(layout: Layout, kind: TypeId, code: TypeId, row: mut<Adapter>): boolean {
    design();
}
