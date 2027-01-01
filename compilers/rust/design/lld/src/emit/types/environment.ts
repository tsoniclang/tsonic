/** [lld]
 * Keep captures with a native lifetime even in an environment without a call. Name only the fields with no read or explicit end as storage-only.
 * Owns: The struct of what an arrow has captured, and its two ends.
 * A closure with an explicit cleanup declares its storage and the implementation of its end in the same module.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { mut, uint32 } from "@platform/core";
import type { Selection } from "@program/targets/publication/select";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

/** [lld] Choose a name for a held value only when it has no reader or explicit release. All three uses refer to this choice. */
export function captureName(forms: Forms, id: ClosureId, index: uint32): string {
    design();
}

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    design();
}

/** [lld] Use the selected capture binding in the closure body for the vacancy rule shared by the field and its constructor. */
export function captureSlot(selection: Selection, id: ClosureId, index: uint32): boolean {
    design();
}
