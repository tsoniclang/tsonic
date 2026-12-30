/** [lld]
 * Owns: Caller storage and direct frame creation.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import { type mut } from "@platform/core";
import { type PinnedFrame } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";

import type { Writer } from "./writer.js";

export function pinned(out: mut<Writer>, tree: Tree, row: PinnedFrame): void {
    design();
}
