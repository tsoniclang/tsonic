/** [lld]
 * Owns: Rust names for selected deliveries.
 * Excludes: Inferring source obligations from uses or walking a body.
 */

import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";

export function viewName(id: TypeId): string {
    design();
}

export function viewPath(id: TypeId): string {
    design();
}

export function readPath(id: TypeId): string {
    design();
}
