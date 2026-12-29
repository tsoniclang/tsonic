/** [lld]
 * Owns: The orders of an action after substitution, against the matrix
 * Excludes: The matrix
 */

import { design } from "../design.js";
import { type Atomic } from "../core/operations/machine.js";
import { type OrderMismatch } from "../types/builtins/orders.js";
import type { Types } from "../types/formation/formation.js";
import type { Relocation } from "./relocate.js";

export function invalidOrder(types: Types, map: Relocation, action: Atomic): OrderMismatch | null {
    design();
}
