/** [lld]
 * Owns: The struct of what an arrow has captured, and its two ends.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { ClosureId } from "@core/storage/key";
import type { mut } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

export function environment(tree: mut<Tree>, forms: Forms, id: ClosureId): boolean {
    design();
}
