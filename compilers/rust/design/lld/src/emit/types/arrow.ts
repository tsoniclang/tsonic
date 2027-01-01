/** [lld]
 * Record the public function pointer constructor separately from a captured callable or boxed adapter.
 * Owns: The code of an arrow.
 * Excludes: Reading verification instructions or deciding program behavior.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import { type TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

/** [lld] Supply native owner binding only for an exposed incoming callable. Keep generated driver callbacks on their concrete Stored constructor. */
export function arrow(tree: mut<Tree>, forms: Forms, id: TypeId, exposed: boolean): boolean {
    design();
}
