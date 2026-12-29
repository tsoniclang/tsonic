import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

export function viewName(id: TypeId): string {
    return concat("View_", decimal(id.position));
}

export function viewPath(id: TypeId): string {
    return concat("crate::tsonic_types::", viewName(id));
}

export function readPath(id: TypeId): string {
    return concat(viewPath(id), "_Read");
}
