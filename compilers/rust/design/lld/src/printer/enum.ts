/** [lld]
 * Record the union name and the selected arm at the declaration, including a borrowed view. The whole enum gets no record.
 * Retain fixed receiver arguments through contained storage. Use the owner parameters and the exact bounds of the selected arm actions on an applied release.
 * Emit the lifetime before the parameter list. Copy and clone for generic loan views depend only on the stored fields. A borrowed field can be copied without a bound on its domain.
 * Owns: Enums, their loans and the functions for their arms.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { LoanEnum, type Enumeration } from "../tree/item.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

export function enumeration(out: mut<Writer>, tree: Tree, row: Enumeration | LoanEnum): void {
    design();
}
