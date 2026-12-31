/** [lld]
 * Owns: The struct of what an arrow has captured, and its two ends.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Selection } from "@program/targets/control/select";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    design();
}

/** [lld] Use the selected capture binding in the closure body for the vacancy rule shared by the field and its constructor. */
export function captureSlot(selection: Selection, id: ClosureId, index: uint32): boolean {
    design();
}
