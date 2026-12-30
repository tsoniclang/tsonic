/** [lld]
 * Owns: Rust target support for work.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import type { Writer } from "../writer.js";

export function queues(out: mut<Writer>, tree: Tree): void {
    design();
}

export function enqueue(out: mut<Writer>, tree: Tree, index: uint32, value: string): void {
    design();
}
