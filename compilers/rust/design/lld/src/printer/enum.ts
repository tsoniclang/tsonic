/** [lld]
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
