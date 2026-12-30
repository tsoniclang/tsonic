import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

export function callableType(layout: Layout, type: TypeId): TypeId | null {
    return layout.selection.facts.environmentFree(type) && !layout.releasing.has(type) ? type : null;
}
