import type { Layout } from "../../layout/layout.js";
import type { TypeId } from "@types/rows/type-rows";

export function needsAddress(layout: Layout, type: TypeId, field: uint32): boolean {
    return layout.requests.required.needsAddress(type.position, field);
}
