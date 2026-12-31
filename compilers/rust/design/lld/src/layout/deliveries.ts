/** [lld]
 * Owns: The selected native callable representation.
 * Excludes: Reconstructing call targets from a stored operand.
 */

import { design } from "../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

/** [lld] Use the closed delivery type for the callable payload at this boundary. */
export function callableType(layout: Layout, type: TypeId): TypeId | null {
    design();
}
