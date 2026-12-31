/** [lld]
 * Owns: Rust names for selected deliveries.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";

import type { StructNames } from "./class.js";

export function readPath(names: StructNames, id: TypeId): string {
    design();
}
