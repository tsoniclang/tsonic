/** [lld]
 * Owns: Native loop syntax and labelled break or continue.
 * Excludes: Choosing ownership, control flow or evaluation order.
 */

import { design } from "../../design.js";
import type { mut } from "@platform/core";
import type { Hold, Jump, Repeat } from "../tree/statement.js";
import type { Tree } from "../tree/tree.js";
import type { Writer } from "./writer.js";

/** [lld] Consume the declaration and loop head together only for a stable integral half-open range. A labelled step or intervening effect keeps the original loop. */
/** [lld] Use the selected range only for a direct initializer, test and single update. Preserve the original operands. */
export function rangeHead(out: mut<Writer>, tree: Tree, initial: Hold, row: Repeat): boolean {
    design();
}

/** [lld] Refer to the label assigned to the target identity. A continue via the step block retains its own destination. */
export function jump(out: mut<Writer>, tree: Tree, row: Jump): void {
    design();
}

/** [lld] Write a pre-test with its preparation in the condition. Use the planned index only for a changing collection. Read the same place for its length and element. Bind a generated item by its native name, including a pattern subject with no authored identifier. */
export function opening(out: mut<Writer>, tree: Tree, row: Repeat): void {
    design();
}

export function stepLabel(out: mut<Writer>, tree: Tree, row: Repeat): void {
    design();
}
