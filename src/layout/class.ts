import type { TypeId } from "@types/rows/type-rows";
import { concat, decimal } from "../platform/format.js";

export function structName(id: TypeId): string { return concat("T", decimal(id.position)); }
export function structPath(id: TypeId): string { return concat("crate::tsonic_types::", structName(id)); }
