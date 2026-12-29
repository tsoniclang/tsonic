/** [lld]
 * Owns: Which types an atomic word can hold
 * Excludes: Orders
 */

import { design } from "../../design.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function atomicPayload(bindings: Bindings, types: Types, type: TypeId): boolean {
    design();
}

export function wordPayload(bindings: Bindings, types: Types, type: TypeId, addition: boolean): boolean {
    design();
}
