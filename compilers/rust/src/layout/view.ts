import type { TypeId } from "@types/rows/type-rows";
import { concat } from "../platform/format.js";

import type { StructNames } from "./class.js";

export function readPath(names: StructNames, id: TypeId): string {
    return concat(names.path(id), "_Read");
}
